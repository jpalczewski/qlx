package embedded_test

import (
	"encoding/json"
	"testing"

	"github.com/erxyi/qlx/internal/embedded"
	"github.com/erxyi/qlx/internal/shared/palette"
)

// Color and category names are translated by a key built at render time, so a
// missing entry would only show up as a raw key in the edit forms.
func TestPaletteNamesAreTranslated(t *testing.T) {
	for _, lang := range []string{"en", "pl"} {
		t.Run(lang, func(t *testing.T) {
			raw, err := embedded.Static.ReadFile("static/i18n/" + lang + "/palette.json")
			if err != nil {
				t.Fatal(err)
			}
			var tr map[string]string
			if err := json.Unmarshal(raw, &tr); err != nil {
				t.Fatal(err)
			}
			for _, c := range palette.AllColors() {
				if tr["palette.color_"+c.Name] == "" {
					t.Errorf("no translation for color %q", c.Name)
				}
			}
			for _, c := range palette.IconCategories() {
				if tr["palette.category_"+c.Name] == "" {
					t.Errorf("no translation for icon category %q", c.Name)
				}
			}
		})
	}
}
