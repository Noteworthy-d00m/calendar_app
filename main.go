// Day Score: a small local app. It serves its own page on this computer only,
// opens it in an app window, and keeps everything in a "data" folder.
package main

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

//go:embed ui
var ui embed.FS

const port = "47613"
const keepBackups = 60

var (
	dataDir string
	mu      sync.Mutex
	open    atomic.Int32
	lastUse atomic.Int64
	nameRe  = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}(-before-(restore|clear-\d{6}))?\.json$`)
)

func dataFile() string  { return filepath.Join(dataDir, "dayscore.json") }
func backupDir() string { return filepath.Join(dataDir, "backups") }

func writable(dir string) bool {
	if os.MkdirAll(dir, 0o755) != nil {
		return false
	}
	f, err := os.CreateTemp(dir, ".check")
	if err != nil {
		return false
	}
	f.Close()
	os.Remove(f.Name())
	return true
}

func pickDataDir() (string, error) {
	if d := os.Getenv("DAYSCORE_DATA"); d != "" && writable(d) {
		return d, nil
	}
	if exe, err := os.Executable(); err == nil {
		if d := filepath.Join(filepath.Dir(exe), "data"); writable(d) {
			return d, nil
		}
	}
	if home, err := os.UserHomeDir(); err == nil {
		if d := filepath.Join(home, "Documents", "Day Score", "data"); writable(d) {
			return d, nil
		}
	}
	return "", errors.New("Day Score could not find a folder it can save to. Move the exe to a normal folder, such as Documents, and open it again.")
}

func rev(b []byte) string { h := sha256.Sum256(b); return hex.EncodeToString(h[:8]) }

func writeAtomic(path string, b []byte) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".save")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if _, err = f.Write(b); err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

// The first save of each day keeps a copy of how the file looked before it.
func backupOnce(cur []byte) error {
	if len(cur) == 0 || !json.Valid(cur) {
		return nil
	}
	p := filepath.Join(backupDir(), time.Now().Format("2006-01-02")+".json")
	if _, err := os.Stat(p); err == nil {
		return nil
	}
	if err := os.MkdirAll(backupDir(), 0o755); err != nil {
		return err
	}
	if err := writeAtomic(p, cur); err != nil {
		return err
	}
	l := backups()
	for i := keepBackups; i < len(l); i++ {
		os.Remove(filepath.Join(backupDir(), l[i]))
	}
	return nil
}

func backups() []string {
	out := []string{}
	es, _ := os.ReadDir(backupDir())
	for _, e := range es {
		if nameRe.MatchString(e.Name()) {
			out = append(out, e.Name())
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(out)))
	return out
}

func validData(b []byte) bool {
	var d struct {
		Days map[string]json.RawMessage `json:"days"`
	}
	return json.Unmarshal(b, &d) == nil && d.Days != nil
}

func fail(w http.ResponseWriter, code int, msg string) { http.Error(w, msg, code) }

func handler(host string) http.Handler {
	m := http.NewServeMux()
	sub, _ := fs.Sub(ui, "ui")
	m.Handle("GET /", http.FileServer(http.FS(sub)))
	m.HandleFunc("GET /api/ping", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "dayscore") })
	m.HandleFunc("GET /api/alive", func(w http.ResponseWriter, r *http.Request) {
		open.Add(1)
		defer func() { open.Add(-1); lastUse.Store(time.Now().Unix()) }()
		w.Header().Set("Content-Type", "text/event-stream")
		io.WriteString(w, ": hi\n\n")
		w.(http.Flusher).Flush()
		<-r.Context().Done()
	})
	m.HandleFunc("GET /api/data", func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		b, err := os.ReadFile(dataFile())
		if errors.Is(err, os.ErrNotExist) {
			b, err = nil, nil
		}
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		w.Header().Set("X-Folder", strings.ReplaceAll(fmt.Sprintf("%+q", dataDir), "\n", ""))
		w.Header().Set("X-Rev", rev(b))
		if len(b) == 0 {
			w.WriteHeader(204)
			return
		}
		if !validData(b) {
			fail(w, 422, "damaged")
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(b)
	})
	m.HandleFunc("PUT /api/data", func(w http.ResponseWriter, r *http.Request) {
		b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<20))
		if err != nil || !validData(b) {
			fail(w, 400, "not valid data")
			return
		}
		var p bytes.Buffer
		json.Indent(&p, b, "", " ")
		mu.Lock()
		defer mu.Unlock()
		cur, err := os.ReadFile(dataFile())
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			fail(w, 500, err.Error())
			return
		}
		if r.Header.Get("X-Rev") != rev(cur) {
			fail(w, 409, "changed elsewhere")
			return
		}
		if err = backupOnce(cur); err == nil {
			err = writeAtomic(dataFile(), p.Bytes())
		}
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		w.Header().Set("X-Rev", rev(p.Bytes()))
	})
	m.HandleFunc("GET /api/backups", func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(backups())
	})
	m.HandleFunc("POST /api/restore", func(w http.ResponseWriter, r *http.Request) {
		n := r.URL.Query().Get("name")
		if !nameRe.MatchString(n) {
			fail(w, 400, "unknown backup")
			return
		}
		mu.Lock()
		defer mu.Unlock()
		b, err := os.ReadFile(filepath.Join(backupDir(), n))
		if err != nil || !validData(b) {
			fail(w, 400, "That backup can't be read.")
			return
		}
		cur, err := os.ReadFile(dataFile())
		if err == nil && len(cur) > 0 {
			name := time.Now().Format("2006-01-02") + "-before-restore.json"
			if !validData(cur) { // keep a damaged file too, just not as a backup
				name = "damaged-" + time.Now().Format("2006-01-02-150405") + ".txt"
			}
			err = writeAtomic(filepath.Join(backupDir(), name), cur)
		}
		if err == nil || errors.Is(err, os.ErrNotExist) {
			err = writeAtomic(dataFile(), b)
		}
		if err != nil {
			fail(w, 500, err.Error())
		}
	})
	// Start over. The old file is always kept as a backup first.
	m.HandleFunc("POST /api/clear", func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		cur, err := os.ReadFile(dataFile())
		if err == nil && len(cur) > 0 {
			if err = os.MkdirAll(backupDir(), 0o755); err == nil {
				name := time.Now().Format("2006-01-02") + "-before-clear-" + time.Now().Format("150405") + ".json"
				if !validData(cur) {
					name = "damaged-" + time.Now().Format("2006-01-02-150405") + ".txt"
				}
				err = writeAtomic(filepath.Join(backupDir(), name), cur)
			}
		}
		if err == nil || errors.Is(err, os.ErrNotExist) {
			err = writeAtomic(dataFile(), []byte("{\n \"version\": 2,\n \"days\": {}\n}"))
		}
		if err != nil {
			fail(w, 500, err.Error())
		}
	})
	m.HandleFunc("POST /api/folder", func(w http.ResponseWriter, r *http.Request) {
		if runtime.GOOS == "windows" {
			exec.Command("explorer.exe", dataDir).Start()
		}
	})
	m.HandleFunc("GET /api/reminder", func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(loadReminder())
	})
	m.HandleFunc("POST /api/reminder", func(w http.ResponseWriter, r *http.Request) {
		var c reminder
		if json.NewDecoder(io.LimitReader(r.Body, 1000)).Decode(&c) != nil || (c.Time != "" && !timeRe.MatchString(c.Time)) {
			fail(w, 400, "not a valid time")
			return
		}
		if err := setReminder(c.Time); err != nil {
			fail(w, 500, err.Error())
		}
	})
	m.HandleFunc("POST /api/reminder/test", func(w http.ResponseWriter, r *http.Request) {
		if err := testReminder(); err != nil {
			fail(w, 500, err.Error())
		}
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Only this app's own page may talk to it, never another website.
		if r.Host != host {
			fail(w, 403, "no")
			return
		}
		p := r.URL.Path
		if strings.HasPrefix(p, "/api/") && p != "/api/ping" && p != "/api/alive" && r.Header.Get("X-DayScore") == "" {
			fail(w, 403, "no")
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://ugclyqnvrzkzfaywnieh.supabase.co; frame-ancestors 'none'")
		w.Header().Set("Cache-Control", "no-store")
		m.ServeHTTP(w, r)
	})
}

func browser() string {
	for _, app := range []string{`Microsoft\Edge\Application\msedge.exe`, `Google\Chrome\Application\chrome.exe`} {
		for _, v := range []string{"ProgramFiles(x86)", "ProgramFiles", "LocalAppData"} {
			if r := os.Getenv(v); r != "" {
				p := filepath.Join(r, app)
				if _, err := os.Stat(p); err == nil {
					return p
				}
			}
		}
	}
	return ""
}

func openWindow(url string) *exec.Cmd {
	b := browser()
	if b != "" {
		cache, _ := os.UserCacheDir()
		c := exec.Command(b, "--app="+url, "--user-data-dir="+filepath.Join(cache, "DayScore", "window"),
			"--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--disable-extensions", "--disable-sync", "--window-size=1280,900")
		if c.Start() == nil {
			return c
		}
	}
	if runtime.GOOS == "windows" {
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	}
	return nil
}

func running(addr string) bool {
	c := http.Client{Timeout: 2 * time.Second}
	r, err := c.Get("http://" + addr + "/api/ping")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 20))
	return string(b) == "dayscore"
}

func main() {
	if len(os.Args) > 1 && os.Args[1] == "--remind" && !remind() {
		return
	}
	addr := "127.0.0.1:" + port
	l, err := net.Listen("tcp", addr)
	if err != nil {
		if running(addr) { // already open: show another window of the same app
			openWindow("http://" + addr + "/")
			return
		}
		if l, err = net.Listen("tcp", "127.0.0.1:0"); err != nil {
			alert(err.Error())
			return
		}
		addr = l.Addr().String()
	}
	if dataDir, err = pickDataDir(); err != nil {
		alert(err.Error())
		return
	}
	go refreshReminder()
	go http.Serve(l, handler(addr))
	lastUse.Store(time.Now().Unix() + 60)
	if os.Getenv("DAYSCORE_TEST") != "" {
		select {}
	}
	if c := openWindow("http://" + addr + "/"); c != nil {
		c.Wait()
		lastUse.Store(time.Now().Unix())
	}
	for { // quit shortly after the last window closes
		time.Sleep(time.Second)
		if open.Load() == 0 && time.Now().Unix()-lastUse.Load() > 8 {
			return
		}
	}
}
