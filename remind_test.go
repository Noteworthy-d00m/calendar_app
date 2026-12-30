package main

import (
	"strings"
	"testing"
	"time"
)

func TestNotFilledIn(t *testing.T) {
	d := `{"start":"2027-01-04","habits":[{"id":"a","title":"Stretch","from":"2027-01-01"},{"id":"b","title":"Old","from":"2027-01-01","until":"2027-01-02"}],"plan":[{"from":"2027-01-01","days":{"1":["gym","bjj"]}}],"log":{"2027-01-04":%s}}`
	at := func(s string) time.Time { x, _ := time.ParseInLocation("2006-01-02 15:04", s, time.Local); return x }
	for _, c := range [][3]string{
		{"2027-01-03 21:30", `{}`, ""},
		{"2027-01-04 21:30", `{}`, "Drinking or not|Stretch|Gym (planned today)|BJJ (planned today)|Food|Sleep"},
		{"2027-01-04 21:30", `{"dry":true,"habits":{"a":true},"training":[{"type":"gym"}],"health":3,"sleep":{"q":4}}`, "BJJ (planned today)"},
		{"2027-01-04 21:30", `{"drinks":[{"n":1}],"habits":{"a":true},"training":[{"type":"gym"},{"type":"bjj"}],"food":[{}],"sleep":{}}`, ""},
	} {
		if g := strings.Join(notFilledIn([]byte(strings.Replace(d, "%s", c[1], 1)), at(c[0])), "|"); g != c[2] {
			t.Errorf("%s %s: got %q", c[0], c[1], g)
		}
	}
	if x := taskXML(`C:\A & B\Day Score.exe`, "21:30", `PC\me`); !strings.Contains(x, `<Command>C:\A &amp; B\Day Score.exe</Command>`) || !strings.Contains(x, "T21:30:00") {
		t.Error(x)
	}
}
