package main

import (
	"bytes"
	"encoding/xml"
	"strings"
)

const taskName = "Day Score reminder"

// Runs daily for this user only, without admin rights, also on battery, and catches up if the PC was asleep.
func taskXML(exe, at, user string) string {
	esc := func(s string) string { var b bytes.Buffer; xml.EscapeText(&b, []byte(s)); return b.String() }
	return strings.NewReplacer("{exe}", esc(exe), "{at}", at, "{user}", esc(user)).Replace(`<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Asks you to fill in Day Score if today is not filled in yet.</Description></RegistrationInfo>
  <Triggers><CalendarTrigger><StartBoundary>2026-12-30T{at}:00</StartBoundary><Enabled>true</Enabled><ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger></Triggers>
  <Principals><Principal id="Author"><UserId>{user}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable><Enabled>true</Enabled><ExecutionTimeLimit>PT0S</ExecutionTimeLimit></Settings>
  <Actions Context="Author"><Exec><Command>{exe}</Command><Arguments>--remind</Arguments></Exec></Actions>
</Task>`)
}
