//go:build !windows

package main

import "fmt"

func alert(msg string) { fmt.Println(msg) }
