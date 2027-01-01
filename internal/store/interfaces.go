package store

import "time"

// MaxRecentContainers is the number of recently opened containers retained.
const MaxRecentContainers = 50

// RecentContainer records when and how often a container was opened.
type RecentContainer struct {
	ContainerID  string
	LastOpenedAt time.Time
	OpenCount    int
}

// WorkingSetStore persists the "in use" working set: pinned and recently
// opened containers.
type WorkingSetStore interface {
	// PinContainer pins a container at the end of the pin list. Idempotent.
	PinContainer(id string) error
	// UnpinContainer removes a pin. Idempotent.
	UnpinContainer(id string) error
	// ReorderPins assigns positions following the order of ids. Unpinned or
	// unknown ids are ignored; pins not listed keep their relative order after
	// the listed ones.
	ReorderPins(ids []string) error
	// Pins returns pinned container IDs in display order.
	Pins() []string
	// RecordContainerOpen upserts a recent entry (incrementing open_count) and
	// trims the list to MaxRecentContainers.
	RecordContainerOpen(id string, at time.Time) error
	// RecentContainers returns up to limit entries, newest first.
	RecentContainers(limit int) []RecentContainer
	// ContainerItemCounts returns the number of items directly in each container.
	ContainerItemCounts(ids []string) map[string]int
}

// ContainerStore defines container-related store operations.
type ContainerStore interface {
	GetContainer(id string) *Container
	CreateContainer(parentID, name, desc, color, icon string) *Container
	UpdateContainer(id, name, desc, color, icon string) (*Container, error)
	DeleteContainer(id string) (string, error) // returns parentID
	MoveContainer(id, newParentID string) error
	ContainerChildren(parentID string) []Container
	ContainerItems(containerID string) []Item
	ContainerPath(id string) []Container
	AllContainers() []Container
}

// ItemStore defines item-related store operations.
type ItemStore interface {
	GetItem(id string) *Item
	// UnassignedItems returns the items that are not in any container.
	UnassignedItems() []Item
	// CreateItem creates an item; an empty containerID leaves it unassigned.
	CreateItem(containerID, name, desc string, qty int, color, icon string) *Item
	UpdateItem(id, name, desc string, qty int, color, icon string) (*Item, error)
	DeleteItem(id string) (string, error) // returns containerID
	MoveItem(id, containerID string) error
}

// TagStore defines tag-related store operations.
type TagStore interface {
	GetTag(id string) *Tag
	CreateTag(parentID, name, color, icon string) *Tag
	UpdateTag(id, name, color, icon string) (*Tag, error)
	DeleteTag(id string) (string, error) // returns parentID
	MoveTag(id, newParentID string) error
	AllTags() []Tag
	TagChildren(parentID string) []Tag
	TagPath(id string) []Tag
	TagDescendants(id string) []string
	AddItemTag(itemID, tagID string) error
	RemoveItemTag(itemID, tagID string) error
	AddContainerTag(containerID, tagID string) error
	RemoveContainerTag(containerID, tagID string) error
	ItemsByTag(tagID string) []Item
	ContainersByTag(tagID string) []Container
	ResolveTagIDs(ids []string) []Tag
	TagItemStats(id string) (int, int, error)
}

// BulkStore defines bulk operation store methods.
type BulkStore interface {
	BulkMove(itemIDs, containerIDs []string, targetID string) []BulkError
	BulkDelete(itemIDs, containerIDs []string) ([]string, []BulkError)
	BulkAddTag(itemIDs, containerIDs []string, tagID string) error
}

// SearchStore defines search-related store operations.
type SearchStore interface {
	SearchContainers(query string) []Container
	SearchItems(query string) []Item
	SearchTags(query string) []Tag
	SearchNotes(query string) []Note
	ContainerPath(id string) []Container
}

// PrinterStore defines printer-related store operations.
type PrinterStore interface {
	AllPrinters() []PrinterConfig
	GetPrinter(id string) *PrinterConfig
	AddPrinter(name, encoder, model, transport, address string) *PrinterConfig
	DeletePrinter(id string) error
	UpdatePrinterOffset(id string, offsetX, offsetY int) error
}

// TemplateStore defines template-related store operations.
type TemplateStore interface {
	AllTemplates() []Template
	GetTemplate(id string) *Template
	CreateTemplate(name string, tags []string, target string, widthMM, heightMM float64, widthPx, heightPx int, elements string) (*Template, error)
	UpdateTemplate(id, name string, tags []string, target string, widthMM, heightMM float64, widthPx, heightPx int, elements string) (*Template, error)
	DeleteTemplate(id string) error
}

// ExportStore defines export-related store operations.
type ExportStore interface {
	AllItems() []Item
	AllContainers() []Container
	ExportItems(containerID string, recursive bool) ([]ExportItem, error)
	ExportContainerTree(containerID string) ([]Container, error)
}

// NoteStore defines note-related store operations.
type NoteStore interface {
	GetNote(id string) *Note
	CreateNote(containerID, itemID, title, content, color, icon string) *Note
	UpdateNote(id, title, content, color, icon string) (*Note, error)
	DeleteNote(id string) error
	ContainerNotes(containerID string) []Note
	ItemNotes(itemID string) []Note
}
