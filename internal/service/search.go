package service

import (
	"strings"

	"github.com/erxyi/qlx/internal/store"
)

// ItemMatch is an item search hit together with the path of its container.
type ItemMatch struct {
	Item          store.Item
	ContainerName string
	Path          string // full container path, e.g. "Shelf / Blue Box"
}

// ContainerMatch is a container search hit together with the path of its parent.
type ContainerMatch struct {
	Container  store.Container
	ParentPath string // path above the container, empty for a root container
}

// SearchService provides search functionality (thin passthrough, no mutations).
type SearchService struct {
	store store.SearchStore
}

// NewSearchService creates a new SearchService backed by the given store.
func NewSearchService(s store.SearchStore) *SearchService {
	return &SearchService{store: s}
}

// SearchContainers searches containers by name.
func (s *SearchService) SearchContainers(query string) []store.Container {
	return s.store.SearchContainers(query)
}

// SearchItems searches items by name.
func (s *SearchService) SearchItems(query string) []store.Item {
	return s.store.SearchItems(query)
}

// SearchTags searches tags by name.
func (s *SearchService) SearchTags(query string) []store.Tag {
	return s.store.SearchTags(query)
}

// SearchNotes searches notes by title and content.
func (s *SearchService) SearchNotes(query string) []store.Note {
	return s.store.SearchNotes(query)
}

// SearchItemsWithPath searches items by name and annotates each hit with its
// container path. At most limit hits are returned (limit <= 0 returns none).
func (s *SearchService) SearchItemsWithPath(query string, limit int) []ItemMatch {
	if limit <= 0 {
		return nil
	}
	hits := s.store.SearchItems(query)
	if len(hits) > limit {
		hits = hits[:limit]
	}
	return s.WithItemPaths(hits)
}

// WithItemPaths annotates items with the path of their container.
func (s *SearchService) WithItemPaths(items []store.Item) []ItemMatch {
	paths := s.pathLookup()
	out := make([]ItemMatch, 0, len(items))
	for _, it := range items {
		p := paths(it.ContainerID)
		out = append(out, ItemMatch{Item: it, ContainerName: p.name, Path: p.path})
	}
	return out
}

// WithParentPaths annotates containers with the path of their parent.
func (s *SearchService) WithParentPaths(containers []store.Container) []ContainerMatch {
	paths := s.pathLookup()
	out := make([]ContainerMatch, 0, len(containers))
	for _, c := range containers {
		out = append(out, ContainerMatch{Container: c, ParentPath: paths(c.ParentID).path})
	}
	return out
}

type pathInfo struct{ name, path string }

// pathLookup returns a function that resolves a container ID to its name and
// full path, remembering containers it has already seen.
func (s *SearchService) pathLookup() func(id string) pathInfo {
	cache := map[string]pathInfo{}
	return func(id string) pathInfo {
		if id == "" {
			return pathInfo{}
		}
		if p, ok := cache[id]; ok {
			return p
		}
		chain := s.store.ContainerPath(id)
		names := make([]string, len(chain))
		for i, c := range chain {
			names[i] = c.Name
		}
		p := pathInfo{path: strings.Join(names, " / ")}
		if len(chain) > 0 {
			p.name = chain[len(chain)-1].Name
		}
		cache[id] = p
		return p
	}
}
