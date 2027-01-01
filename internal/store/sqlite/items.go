package sqlite

import (
	"database/sql"

	"github.com/erxyi/qlx/internal/store"
	"github.com/google/uuid"
)

// itemSelectCols lists the columns expected by scanItem. An unassigned item has
// a NULL container_id, which is read as an empty string.
const itemSelectCols = `id, COALESCE(container_id, ''), name, description, color, icon, quantity, created_at`

// scanItem scans a single row into a store.Item.
// It expects the columns of itemSelectCols, in that order.
func scanItem(row interface {
	Scan(dest ...any) error
}) (store.Item, error) {
	var item store.Item
	err := row.Scan(&item.ID, &item.ContainerID, &item.Name, &item.Description,
		&item.Color, &item.Icon, &item.Quantity, &item.CreatedAt)
	return item, err
}

// scanItems drains and closes rows, then loads the tag IDs of every item. The
// cursor must be closed first because the pool has a single connection.
func (s *SQLiteStore) scanItems(rows *sql.Rows) []store.Item {
	var items []store.Item
	for rows.Next() {
		item, err := scanItem(rows)
		if err != nil {
			continue
		}
		items = append(items, item)
	}
	_ = rows.Close()

	for i := range items {
		items[i].TagIDs = s.itemTagIDs(items[i].ID)
	}
	return items
}

// UnassignedItems returns all items that are not in any container.
func (s *SQLiteStore) UnassignedItems() []store.Item {
	rows, err := s.db.Query(
		`SELECT ` + itemSelectCols + ` FROM items WHERE container_id IS NULL ORDER BY name`)
	if err != nil {
		return nil
	}
	return s.scanItems(rows)
}

// GetItem returns the item with the given ID, or nil if not found.
func (s *SQLiteStore) GetItem(id string) *store.Item {
	row := s.db.QueryRow(
		`SELECT `+itemSelectCols+` FROM items WHERE id = ?`, id)
	item, err := scanItem(row)
	if err != nil {
		return nil
	}
	item.TagIDs = s.itemTagIDs(item.ID)
	return &item
}

// CreateItem inserts a new item into the given container and returns it, or nil on error.
// An empty containerID creates an unassigned item.
func (s *SQLiteStore) CreateItem(containerID, name, desc string, qty int, color, icon string) *store.Item {
	id := uuid.New().String()
	var cid *string
	if containerID != "" {
		cid = &containerID
	}
	_, err := s.db.Exec(
		`INSERT INTO items (id, container_id, name, description, quantity, color, icon) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id, cid, name, desc, qty, color, icon)
	if err != nil {
		return nil
	}
	return s.GetItem(id)
}

// UpdateItem updates the mutable fields of an item and returns the updated record.
// Returns store.ErrItemNotFound if no row matched.
func (s *SQLiteStore) UpdateItem(id, name, desc string, qty int, color, icon string) (*store.Item, error) {
	res, err := s.db.Exec(
		`UPDATE items SET name=?, description=?, quantity=?, color=?, icon=?, updated_at=datetime('now') WHERE id=?`,
		name, desc, qty, color, icon, id)
	if err != nil {
		return nil, err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return nil, store.ErrItemNotFound
	}
	return s.GetItem(id), nil
}

// DeleteItem removes an item by ID and returns its container ID
// (empty for an unassigned item).
// Returns store.ErrItemNotFound if no row matched.
func (s *SQLiteStore) DeleteItem(id string) (string, error) {
	item := s.GetItem(id)
	if item == nil {
		return "", store.ErrItemNotFound
	}
	containerID := item.ContainerID
	_, err := s.db.Exec(`DELETE FROM items WHERE id = ?`, id)
	if err != nil {
		return "", err
	}
	return containerID, nil
}

// MoveItem sets a new container for the given item.
// Returns store.ErrItemNotFound if no row matched.
// Returns store.ErrInvalidContainer if the target container does not exist.
func (s *SQLiteStore) MoveItem(id, containerID string) error {
	if s.GetContainer(containerID) == nil {
		return store.ErrInvalidContainer
	}
	res, err := s.db.Exec(
		`UPDATE items SET container_id=?, updated_at=datetime('now') WHERE id=?`, containerID, id)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return store.ErrItemNotFound
	}
	return nil
}
