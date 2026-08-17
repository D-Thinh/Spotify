# 🎧 Spotify Clone

A front-end web application that replicates the core interface and functionality of **Spotify**, built by consuming a pre-built REST API (via Postman Collection). The project focuses on recreating a real-world, production-style music streaming experience — from authentication to a fully working player.

**Base URL:** `https://spotify.f8team.dev`

---

## 📖 Overview

This project is a hands-on exercise in building a complex, data-driven single-page application. It covers common real-world patterns such as authentication flows, debounced search, optimistic UI updates, context menus, drag-free layout switching, and audio playback control — all modeled closely after the real Spotify web app.

---

## ✨ Features

### 🔐 Authentication

- Sign up with email/password validation (min. 6 characters, upper/lowercase + number)
- Sign in with error handling for invalid credentials
- Sign out and session state reflected across the Header
- Auto login after successful registration

### 🔍 Search

- Trending search suggestions on input focus
- Live universal search results while typing (debounced)
- Click-through to Playlist / Artist / Album detail pages

### 📚 Library Sidebar

- 4 display modes: **Compact List**, **Default List**, **Compact Grid**, **Default Grid**
- Inline search within the sidebar
- Filter by **Playlists / Artists / Albums**
- Sort by **Recently Added**, **Alphabetical**, or **Creator**
- Right-click context menu (Unfollow / Remove from Library / Delete)
- Create new playlists with auto-generated names, custom cover upload, and public/private toggle

### 🏠 Home Page

- **Today's Biggest Hits** — trending tracks
- **Trending Artists**
- **Popular Albums**
- **All Playlists**

### 📄 Detail Pages

- **Playlist** — owner, track list, total duration, public/private toggle, delete (if owner), follow/unfollow
- **Artist** — albums, tracks, follow/unfollow
- **Album** — owner, track list, total duration, play count, like/unlike
- **Track** — artist, album, duration, "Add to Playlist" & "Save to Liked Songs" menu

### 🎵 Player

- Play / Pause, Next / Previous
- Progress bar with elapsed/total time
- Seek bar (drag to scrub)
- Volume control
- Repeat / Shuffle
- Now-playing info (cover, title, artist)

### 💬 Tooltips

Hover tooltips on all key interactive icons (Home, Avatar, Create Playlist, Sidebar Search, and all Player controls), matching Spotify's native UX.

---

## 🔌 APIs Used

| Module      | Purpose                           |
| ----------- | --------------------------------- |
| `Auth`      | Register, login, logout           |
| `Search`    | Trending & universal search       |
| `Playlists` | CRUD, follow/unfollow, add tracks |
| `Artists`   | Details, follow/unfollow          |
| `Albums`    | Details, like/unlike              |
| `Tracks`    | Details, like/unlike              |
| `Upload`    | Playlist cover image upload       |

---

## 🛠️ Notes for Implementation

- Use debouncing for search input to minimize API calls
- Sidebar list state (view mode, filter, sort) should persist during navigation
- UI should reflect real-time updates after create/update/delete actions (e.g. sidebar refresh after playlist edits)
