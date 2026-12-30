package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

// The evening reminder. The setting belongs to this PC, so it is not kept with the logs.
type reminder struct {
	Time string `json:"time"`
	Exe  string `json:"exe,omitempty"`
}

var timeRe = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)

func reminderFile() string {
	d, err := os.UserConfigDir()
	if err != nil {
		d = os.TempDir()
	}
	return filepath.Join(d, "DayScore", "reminder.json")
}

func loadReminder() (c reminder) {
	b, _ := os.ReadFile(reminderFile())
	json.Unmarshal(b, &c)
	return
}

func setReminder(at string) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	if at == "" {
		err = removeTask()
	} else {
		err = createTask(exe, at)
	}
	if err != nil {
		return err
	}
	b, _ := json.Marshal(reminder{Time: at, Exe: exe})
	if err = os.MkdirAll(filepath.Dir(reminderFile()), 0o755); err != nil {
		return err
	}
	return os.WriteFile(reminderFile(), b, 0o644)
}

// If the app was moved, point the reminder at its new place.
func refreshReminder() {
	c := loadReminder()
	if exe, err := os.Executable(); err == nil && c.Time != "" && c.Exe != exe {
		setReminder(c.Time)
	}
}

type dayLog struct {
	Dry      bool              `json:"dry"`
	Drinks   []json.RawMessage `json:"drinks"`
	Food     []json.RawMessage `json:"food"`
	Health   *int              `json:"health"`
	Habits   map[string]bool   `json:"habits"`
	Training []struct {
		Type string `json:"type"`
	} `json:"training"`
	Sleep *json.RawMessage `json:"sleep"`
}

// What is still empty for the day, in plain words. Nothing before the start date.
func notFilledIn(b []byte, now time.Time) []string {
	var d struct {
		Start  string            `json:"start"`
		Log    map[string]dayLog `json:"log"`
		Habits []struct {
			ID, Title, From, Until string
		} `json:"habits"`
		Plan []struct {
			From string              `json:"from"`
			Days map[string][]string `json:"days"`
		} `json:"plan"`
	}
	day := now.Format("2006-01-02")
	json.Unmarshal(b, &d)
	if day < d.Start {
		return nil
	}
	l, out := d.Log[day], []string{}
	if !l.Dry && len(l.Drinks) == 0 {
		out = append(out, "Drinking or not")
	}
	for _, h := range d.Habits {
		if h.From <= day && (h.Until == "" || day < h.Until) && !l.Habits[h.ID] {
			out = append(out, h.Title)
		}
	}
	var today []string
	for _, p := range d.Plan {
		if p.From <= day {
			today = p.Days[string(rune('0'+int(now.Weekday())))]
		}
	}
	for _, t := range today {
		done := false
		for _, x := range l.Training {
			done = done || x.Type == t
		}
		if !done {
			out = append(out, map[string]string{"gym": "Gym", "bjj": "BJJ"}[t]+" (planned today)")
		}
	}
	if len(l.Food) == 0 && l.Health == nil {
		out = append(out, "Food")
	}
	if l.Sleep == nil {
		out = append(out, "Sleep")
	}
	return out
}

func testFlag() string { return reminderFile() + ".test" }

// Runs the real Windows task, so a test covers the whole path.
func testReminder() error {
	if err := os.WriteFile(testFlag(), nil, 0o644); err != nil {
		return err
	}
	err := runTask()
	if err != nil {
		os.Remove(testFlag())
	}
	return err
}

// Shows the pop-up if needed. True means: open the app.
func remind() bool {
	if os.Remove(testFlag()) == nil {
		return ask("The evening reminder works.\n\nOn a real evening this lists what is not filled in yet.\n\nOpen Day Score now?")
	}
	var err error
	if dataDir, err = pickDataDir(); err != nil {
		return false
	}
	b, _ := os.ReadFile(dataFile())
	now, which := time.Now(), "today"
	if now.Format("15:04") < loadReminder().Time { // the PC was off last night, so this is about yesterday
		now, which = now.AddDate(0, 0, -1), "for yesterday"
	}
	left := notFilledIn(b, now)
	if len(left) == 0 {
		return false
	}
	return ask("Not filled in yet " + which + ":\n\n   " + strings.Join(left, "\n   ") + "\n\nOpen Day Score now?")
}
