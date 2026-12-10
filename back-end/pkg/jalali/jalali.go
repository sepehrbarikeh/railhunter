package jalali

import (
	"fmt"
	"time"
	_ "time/tzdata" // embed tz database so Asia/Tehran works in minimal images

	pcalendar "github.com/yaa110/go-persian-calendar"
)

type Date struct {
	Year  int
	Month int
	Day   int
}

var monthNames = map[int]string{
	1:  "فروردین",
	2:  "اردیبهشت",
	3:  "خرداد",
	4:  "تیر",
	5:  "مرداد",
	6:  "شهریور",
	7:  "مهر",
	8:  "آبان",
	9:  "آذر",
	10: "دی",
	11: "بهمن",
	12: "اسفند",
}

var tehran = loadTehran()

func loadTehran() *time.Location {
	loc, err := time.LoadLocation("Asia/Tehran")
	if err != nil {
		return time.FixedZone("IRST", 3*3600+1800)
	}
	return loc
}

// Tehran returns the Asia/Tehran location. All calendar-day logic in the
// project uses it so a "day" means the same thing on every server timezone.
func Tehran() *time.Location { return tehran }

// StartOfDay returns midnight of t's calendar day in Tehran.
func StartOfDay(t time.Time) time.Time {
	t = t.In(tehran)
	y, m, d := t.Date()
	return time.Date(y, m, d, 0, 0, 0, 0, tehran)
}

func FromTime(t time.Time) Date {
	j := pcalendar.New(t.In(tehran))

	return Date{
		Year:  j.Year(),
		Month: int(j.Month()),
		Day:   j.Day(),
	}
}

func (d Date) MonthName() string {
	return monthNames[d.Month]
}

// String formats the date as YYYY/MM/DD (Jalali), e.g. 1405/07/18.
func (d Date) String() string {
	return fmt.Sprintf("%04d/%02d/%02d", d.Year, d.Month, d.Day)
}
