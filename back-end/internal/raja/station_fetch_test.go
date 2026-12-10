package raja

import (
	"strings"
	"testing"
)

const sampleStationJSON = `[
  {"Code":1,"EnglishName":"TEHRAN","Group":"ایستگاه های پردد","IsCarTicket":true,"IsExclusion":false,"Name":"تهران","TelCode":"021"},
  {"Code":191,"EnglishName":"MASHHAD","Group":"ایستگاه های پردد","IsCarTicket":true,"IsExclusion":false,"Name":"مشهد","TelCode":"051"}
]`

func TestParseStationList(t *testing.T) {
	stations, err := ParseStationList("\ufeff" + sampleStationJSON) // BOM must be tolerated
	if err != nil {
		t.Fatalf("ParseStationList: %v", err)
	}

	if len(stations) != 2 {
		t.Fatalf("got %d stations, want 2", len(stations))
	}

	tehran := stations[0]
	if tehran.Code != 1 || tehran.Name != "تهران" || tehran.EnglishName != "TEHRAN" ||
		tehran.Group != "ایستگاه های پردد" || tehran.TelCode != "021" ||
		!tehran.IsCarTicket || tehran.IsExclusion {
		t.Fatalf("unexpected first station: %+v", tehran)
	}
}

func TestParseStationListErrors(t *testing.T) {
	if _, err := ParseStationList("[]"); err == nil {
		t.Fatal("expected an error for an empty list")
	}

	_, err := ParseStationList("<html>blocked</html>")
	if err == nil {
		t.Fatal("expected a decode error for non-JSON content")
	}
	if !strings.Contains(err.Error(), "<html>") {
		t.Fatalf("error should show what the server returned, got: %v", err)
	}
}

func TestStationResolverUsesFullStationData(t *testing.T) {
	resolver := NewStationResolver([]Station{
		{Name: "قم", RajaCode: 61, EnglishName: "QOM", TelCode: "025"},
	})

	got, err := resolver.Resolve(" قم ")
	if err != nil || got.RajaCode != 61 || got.EnglishName != "QOM" {
		t.Fatalf("Resolve = (%+v, %v)", got, err)
	}

	// Entries added later (e.g. from the database) override the defaults.
	resolver.Add(Station{Name: "تهران", RajaCode: 1, EnglishName: "TEHRAN", Group: "پردد"})
	tehran, err := resolver.Resolve("تهران")
	if err != nil || tehran.EnglishName != "TEHRAN" || tehran.Group != "پردد" {
		t.Fatalf("Resolve(تهران) = (%+v, %v)", tehran, err)
	}

	if _, err := resolver.Resolve("ناشناس"); err == nil {
		t.Fatal("expected ErrStationNotFound")
	}
}
