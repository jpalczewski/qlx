package sqlite

import (
	"database/sql"
	"errors"
	"testing"

	"github.com/erxyi/qlx/internal/store"
	"github.com/pressly/goose/v3"
)

func TestItemStore_Unassigned(t *testing.T) {
	db := testStore(t)
	box := db.CreateContainer("", "Box", "", "", "")
	db.CreateItem(box.ID, "Boxed Widget", "", 1, "", "")
	tag := db.CreateTag("", "spare", "", "")

	loose := db.CreateItem("", "Loose Widget", "", 2, "", "")
	if loose == nil {
		t.Fatal("CreateItem without a container returned nil")
	}
	if loose.ContainerID != "" {
		t.Errorf("ContainerID = %q, want empty", loose.ContainerID)
	}
	if err := db.AddItemTag(loose.ID, tag.ID); err != nil {
		t.Fatal(err)
	}

	got := db.UnassignedItems()
	if len(got) != 1 || got[0].ID != loose.ID || len(got[0].TagIDs) != 1 {
		t.Fatalf("UnassignedItems = %+v, want only the loose item with its tag", got)
	}

	// Every query that reads items must cope with a NULL container.
	if n := len(db.AllItems()); n != 2 {
		t.Errorf("AllItems returned %d items, want 2", n)
	}
	if n := len(db.SearchItems("widget")); n != 2 {
		t.Errorf("SearchItems returned %d items, want 2", n)
	}
	if n := len(db.ItemsByTag(tag.ID)); n != 1 {
		t.Errorf("ItemsByTag returned %d items, want 1", n)
	}
	exported, err := db.ExportItems("", false)
	if err != nil || len(exported) != 2 {
		t.Errorf("ExportItems returned %d items (err %v), want 2", len(exported), err)
	}

}

func TestItemStore_MoveUnassigned(t *testing.T) {
	db := testStore(t)
	box := db.CreateContainer("", "Box", "", "", "")
	loose := db.CreateItem("", "Loose Widget", "", 1, "", "")

	// Moving is how an item gets its place; it cannot be moved to nowhere.
	if err := db.MoveItem(loose.ID, ""); !errors.Is(err, store.ErrInvalidContainer) {
		t.Errorf("MoveItem to empty container: err = %v, want ErrInvalidContainer", err)
	}
	if errs := db.BulkMove([]string{loose.ID}, nil, box.ID); len(errs) != 0 {
		t.Fatalf("BulkMove: %v", errs)
	}
	if n := len(db.UnassignedItems()); n != 0 {
		t.Errorf("%d unassigned items after the move, want 0", n)
	}
	if n := len(db.ContainerItems(box.ID)); n != 1 {
		t.Errorf("container has %d items, want 1", n)
	}
}

// openVersion4 returns a populated database as it was before migration 005.
func openVersion4(t *testing.T) *sql.DB {
	t.Helper()
	raw, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = raw.Close() })
	raw.SetMaxOpenConns(1)
	if err := setPragmas(raw); err != nil {
		t.Fatal(err)
	}
	if err := goose.UpTo(raw, "migrations", 4); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{
		`INSERT INTO containers (id, name) VALUES ('c1', 'Box')`,
		`INSERT INTO items (id, container_id, name) VALUES ('gone', 'c1', 'Gone'), ('i1', 'c1', 'Widget')`,
		`DELETE FROM items WHERE id = 'gone'`, // leaves a rowid gap
		`INSERT INTO tags (id, name) VALUES ('t1', 'spare')`,
		`INSERT INTO item_tags (item_id, tag_id) VALUES ('i1', 't1')`,
		`INSERT INTO notes (id, item_id, title) VALUES ('n1', 'i1', 'Note')`,
	} {
		if _, err := raw.Exec(q); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
	}
	return raw
}

// TestMigration005_KeepsItemData guards against rebuilding the items table,
// which would cascade into tags and notes.
func TestMigration005_KeepsItemData(t *testing.T) {
	raw := openVersion4(t)
	if err := goose.Up(raw, "migrations"); err != nil {
		t.Fatal(err)
	}
	db := &SQLiteStore{db: raw}

	item := db.GetItem("i1")
	if item == nil || item.ContainerID != "c1" || len(item.TagIDs) != 1 {
		t.Fatalf("item after migration = %+v, want container c1 and one tag", item)
	}
	if n := len(db.ItemNotes("i1")); n != 1 {
		t.Errorf("%d notes after migration, want 1", n)
	}
	if hits := db.SearchItems("widget"); len(hits) != 1 || hits[0].ID != "i1" {
		t.Errorf("SearchItems after migration = %+v, want i1", hits)
	}
	if _, err := raw.Exec(`INSERT INTO items_fts(items_fts) VALUES ('integrity-check')`); err != nil {
		t.Errorf("search index integrity: %v", err)
	}
	if db.CreateItem("missing", "Bad", "", 1, "", "") != nil {
		t.Error("foreign key on container_id is no longer enforced")
	}
}

// TestMigration005_Rollback checks that rolling back keeps unassigned items by
// giving them a container, and that the migration can be applied again.
func TestMigration005_Rollback(t *testing.T) {
	raw := openVersion4(t)
	if err := goose.Up(raw, "migrations"); err != nil {
		t.Fatal(err)
	}
	db := &SQLiteStore{db: raw}
	loose := db.CreateItem("", "Loose", "", 1, "", "")
	if err := goose.Down(raw, "migrations"); err != nil {
		t.Fatal(err)
	}
	if got := db.GetItem(loose.ID); got == nil || got.ContainerID == "" {
		t.Errorf("item after rollback = %+v, want it in a container", got)
	}
	if err := goose.Up(raw, "migrations"); err != nil {
		t.Errorf("re-applying the migration: %v", err)
	}
}
