//go:build !windows

package main

import "fmt"

func createTask(exe, at string) error { return nil }
func removeTask() error               { return nil }
func ask(msg string) bool             { fmt.Println(msg); return false }
func runTask() error                  { return nil }
