package main

import (
	"encoding/binary"
	"errors"
	"os"
	"os/exec"
	"os/user"
	"strings"
	"syscall"
	"unicode/utf16"
	"unsafe"
)

func schtasks(args ...string) error {
	c := exec.Command("schtasks.exe", args...)
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if out, err := c.CombinedOutput(); err != nil {
		if s := strings.TrimSpace(string(out)); s != "" {
			return errors.New(s)
		}
		return err
	}
	return nil
}

func createTask(exe, at string) error {
	u, err := user.Current()
	if err != nil {
		return err
	}
	f, err := os.CreateTemp("", "dayscore-*.xml")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	f.Write([]byte{0xff, 0xfe})
	err = binary.Write(f, binary.LittleEndian, utf16.Encode([]rune(taskXML(exe, at, u.Username))))
	f.Close()
	if err != nil {
		return err
	}
	return schtasks("/Create", "/F", "/TN", taskName, "/XML", f.Name())
}

func removeTask() error {
	if schtasks("/Query", "/TN", taskName) != nil {
		return nil // already gone
	}
	return schtasks("/Delete", "/F", "/TN", taskName)
}

func ask(msg string) bool {
	t, _ := syscall.UTF16PtrFromString("Day Score")
	m, _ := syscall.UTF16PtrFromString(msg)
	// Yes/No, question icon, on top of other windows
	r, _, _ := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x4|0x20|0x10000|0x40000)
	return r == 6
}

func runTask() error { return schtasks("/Run", "/TN", taskName) }
