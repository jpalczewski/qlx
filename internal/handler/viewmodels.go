package handler

import (
	"strconv"
	"strings"

	"github.com/erxyi/qlx/internal/print/encoder"
	"github.com/erxyi/qlx/internal/service"
	"github.com/erxyi/qlx/internal/shared/webutil"
	"github.com/erxyi/qlx/internal/store"
)

// PageData is the top-level template context for all page renders.
type PageData struct {
	Lang       string
	translator *webutil.Translations
	Data       any
}

// T returns the translation for key in the active language.
func (p PageData) T(key string) string {
	return p.translator.Get(p.Lang, key)
}

// Plural returns the translation of base+"_one"/"_few"/"_many" matching n in
// the active language, with "{n}" replaced by the number. Polish uses all
// three forms (1 / 2-4 except 12-14 / the rest); other languages use "_one"
// for 1 and "_many" otherwise.
func (p PageData) Plural(base string, n int) string {
	form := "many"
	switch {
	case n == 1:
		form = "one"
	case p.Lang == "pl" && n%10 >= 2 && n%10 <= 4 && (n%100 < 12 || n%100 > 14):
		form = "few"
	}
	return strings.ReplaceAll(p.translator.Get(p.Lang, base+"_"+form), "{n}", strconv.Itoa(n))
}

// ContainerListData is the view model for the container list page.
type ContainerListData struct {
	Children  []store.Container
	Items     []store.Item
	Container *store.Container
	Path      []store.Container
	Printers  []store.PrinterConfig
	Templates []store.Template
	Schemas   []string
	NoteCount int
}

// UnassignedData is the view model for the page of items without a container.
type UnassignedData struct {
	Items []store.Item
}

// ItemDetailData is the view model for the item detail page.
type ItemDetailData struct {
	Item      *store.Item
	Path      []store.Container
	Printers  []store.PrinterConfig
	Templates []store.Template
	Schemas   []string
	NoteCount int
}

// PrinterWithState combines a printer config with its current connection state.
type PrinterWithState struct {
	store.PrinterConfig
	State    string // ConnState as string for template comparisons
	StateMsg string // error message when State == "error"
}

// PrintersData is the view model for the printers page.
type PrintersData struct {
	Printers   []PrinterWithState
	Encoders   []EncoderData
	Transports []TransportOption
}

// TransportOption is one entry of the transport select in the printer form.
type TransportOption struct {
	Value       string // registry name submitted by the form
	Label       string // human-readable display label
	Placeholder string // example address for the address input
	Disabled    bool   // true when the transport is not available in this build
}

// EncoderData represents an encoder and its supported models.
type EncoderData struct {
	Name   string
	Models []encoder.ModelInfo
}

// TemplateListData is the view model for the template list page.
type TemplateListData struct {
	Templates []store.Template
	Tags      []string
	ActiveTag string
}

// TagTreeData is the view model for the tag tree page.
type TagTreeData struct {
	Tags         []store.Tag
	Parent       *store.Tag
	Path         []store.Tag
	ChildCounts  map[string]int // tag ID → number of direct children
	DefaultColor string
	DefaultIcon  string
}

// ContainerFormData is the view model for the container create/edit form.
type ContainerFormData struct {
	Container *store.Container
	Path      []store.Container
	ParentID  string
}

// ItemFormData is the view model for the item create/edit form.
type ItemFormData struct {
	Item        *store.Item
	Path        []store.Container
	ContainerID string
}

// SearchResultsData is the view model for search results.
type SearchResultsData struct {
	Query      string
	Containers []service.ContainerMatch
	Items      []service.ItemMatch
	Tags       []store.Tag
	Notes      []store.Note
}

// TagChipsData is the view model for tag chips partial.
type TagChipsData struct {
	ObjectID   string
	ObjectType string
	Tags       []store.Tag
}

// TagStats holds statistics for a tag detail page.
type TagStats struct {
	ItemCount      int
	ContainerCount int
	TotalQuantity  int
}

// TagDetailData is the view model for the tag detail page.
type TagDetailData struct {
	Tag        store.Tag
	Path       []store.Tag
	Items      []store.Item
	Containers []store.Container
	Stats      TagStats
	Children   []store.Tag
}

// DesignerData is the view model for the template designer page.
type DesignerData struct {
	TemplateID        string
	TemplateName      string
	TemplateTags      string
	Target            string
	Width             float64
	Height            float64
	TemplateJSON      string
	PrinterModels     []encoder.ModelInfo
	PrinterModelsJSON string
	PreviewDataJSON   string
}

// QuickPrintData is the view model for the quick print page.
type QuickPrintData struct {
	Printers []store.PrinterConfig
	Schemas  []string
}

// DebugToolsData is the view model for the debug tools page.
type DebugToolsData struct {
	Printers []store.PrinterConfig
	Schemas  []string
	Fonts    []string
}

// SettingsData is the view model for the settings page.
type SettingsData struct{}

// StatsViewModel is the view model for the /stats page.
type StatsViewModel struct {
	Containers     int       `json:"containers"`
	RootContainers int       `json:"root_containers"`
	Items          int       `json:"items"`
	TotalQty       int       `json:"total_qty"`
	Tags           []TagStat `json:"tags"`
}

// TagStat holds usage statistics for a single tag.
type TagStat struct {
	Name           string `json:"name"`
	Color          string `json:"color"`
	Icon           string `json:"icon"`
	ItemCount      int    `json:"item_count"`
	ContainerCount int    `json:"container_count"`
	TotalUses      int    `json:"total_uses"`
}

// FlatContainer is a flattened container with its ancestor path for autocomplete.
type FlatContainer struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Icon string `json:"icon"`
	Path string `json:"path"`
}

// NotesTabData is the view model for the notes tab partial.
type NotesTabData struct {
	Notes       []store.Note
	ContainerID string
	ItemID      string
	// ParentType is "container" or "item" — used in the hidden input name.
	ParentType string
	// ParentID is the ID of the parent container or item.
	ParentID string
}
