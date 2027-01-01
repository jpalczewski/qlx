-- +goose Up

-- Make items.container_id nullable: NULL means the item is not assigned to any
-- container yet. The column is swapped in place instead of rebuilding the
-- table, because DROP TABLE with foreign keys enabled would cascade into
-- item_tags and notes, and new rowids would break the items_fts index.
DROP INDEX idx_items_container;
ALTER TABLE items ADD COLUMN new_container_id TEXT REFERENCES containers(id);
UPDATE items SET new_container_id = container_id;
ALTER TABLE items DROP COLUMN container_id;
ALTER TABLE items RENAME COLUMN new_container_id TO container_id;
CREATE INDEX idx_items_container ON items(container_id);

-- +goose Down

-- Older versions cannot read a NULL container_id, so unassigned items are
-- collected in a container instead of being lost. The column stays nullable.
INSERT OR IGNORE INTO containers (id, name)
SELECT 'unassigned-items', 'Unassigned'
WHERE EXISTS (SELECT 1 FROM items WHERE container_id IS NULL);
UPDATE items SET container_id = 'unassigned-items' WHERE container_id IS NULL;
