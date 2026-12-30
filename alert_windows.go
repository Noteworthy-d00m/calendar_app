package main

import (
	"syscall"
	"unsafe"
)

func alert(msg string) {
	t, _ := syscall.UTF16PtrFromString("Day Score")
	m, _ := syscall.UTF16PtrFromString(msg)
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x30)
}
