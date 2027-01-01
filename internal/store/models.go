package store

import "time"

// Tag represents a hierarchical label tag for categorising items and containers.
type Tag struct {
	ID        string    `json:"id"`
	ParentID  string    `json:"parent_id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
	Color     string    `json:"color"`
	Icon      string    `json:"icon"`
}

type Container struct {
	ID          string    `json:"id"`
	ParentID    string    `json:"parent_id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	TagIDs      []string  `json:"tag_ids"`
	Color       string    `json:"color"`
	Icon        string    `json:"icon"`
}

type Item struct {
	ID          string    `json:"id"`
	ContainerID string    `json:"container_id"` // empty when the item is unassigned
	Name        string    `json:"name"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	Quantity    int       `json:"quantity"`
	TagIDs      []string  `json:"tag_ids"`
	Color       string    `json:"color"`
	Icon        string    `json:"icon"`
}

// Note represents a sticky annotation attached to a container or item.
type Note struct {
	ID          string    `json:"id"`
	ContainerID string    `json:"container_id,omitempty"`
	ItemID      string    `json:"item_id,omitempty"`
	Title       string    `json:"title"`
	Content     string    `json:"content"`
	Color       string    `json:"color"`
	Icon        string    `json:"icon"`
	CreatedAt   time.Time `json:"created_at"`
}

type PrinterConfig struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Encoder   string `json:"encoder"`
	Model     string `json:"model"`
	Transport string `json:"transport"`
	Address   string `json:"address"`
	OffsetX   int    `json:"offset_x"` // calibration: shift image right (px)
	OffsetY   int    `json:"offset_y"` // calibration: shift image down (px)
}

// BulkError records a failure for a single ID within a bulk operation.
type BulkError struct {
	ID     string `json:"id"`
	Reason string `json:"reason"`
}

// Template defines a reusable label layout.
type Template struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Tags      []string  `json:"tags"`
	Target    string    `json:"target"`    // "universal" or "printer:B1"
	WidthMM   float64   `json:"width_mm"`  // universal only
	HeightMM  float64   `json:"height_mm"` // universal only
	WidthPx   int       `json:"width_px"`  // printer-specific only
	HeightPx  int       `json:"height_px"` // printer-specific only
	Elements  string    `json:"elements"`  // JSON array of QLX elements
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}
