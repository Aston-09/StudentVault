---
name: Student Vault
description: A restrained academic portfolio with tactile books and shared organisation spaces.
colors:
  canvas: "#112c31"
  sidebar: "#0d2429"
  surface: "#1a363b"
  line: "#365055"
  peach: "#e6ba91"
  lavender: "#c2b8df"
  text: "#f2f0e9"
  muted: "#acbdbb"
typography:
  display:
    fontFamily: "Georgia, serif"
    fontSize: "43px"
    fontWeight: 400
    lineHeight: 1.13
  heading:
    fontFamily: "Georgia, serif"
    fontSize: "36px"
    fontWeight: 400
    lineHeight: 1.2
  body:
    fontFamily: "Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    lineHeight: 1.65
rounded:
  control: "6px"
  panel: "9px"
spacing:
  control-gap: "12px"
  panel-gap: "24px"
  panel-padding: "28px"
  section-gap: "40px"
components:
  button-primary:
    backgroundColor: "{colors.peach}"
    textColor: "{colors.canvas}"
    rounded: "{rounded.control}"
    padding: "11px 18px"
    height: "44px"
---

## Overview
Student Vault is a calm academic archive. Clear records, readable titles, and quiet controls carry the experience. Organisation spaces reuse the same visual vocabulary.

## Colors
Deep muted teal grounds the workspace; warm peach marks primary actions and focus. Lavender, sage, and brown distinguish book covers. Cream is reserved for the open certificate document.

## Typography
Georgia carries page headings and book covers. Segoe UI carries controls, forms, and metadata. Desktop page titles are 36px, mobile 32px. Metadata is 12–13px; mobile form fields are 16px.

## Layout
A 236px desktop sidebar sits beside an 88px topbar and 1120px workspace. Desktop content padding is 48px. Navigation becomes horizontal below 780px; forms and organisation panels stack below 580px. The certificate reader uses one page below 700px. Profile tabs fit on phones.

## Elevation & Depth
Working panels use opaque surfaces and thin borders. Shadows belong to books and the authentication panel. The campus illustration lives within the dashboard introduction. Dashboard and authentication scenery are static.

## Shapes
Controls use 6px radii, panels 9px, the illustrated introduction 10px. Books keep a fine spine and paper edge. Controls have 44px targets and form fields are 48px tall.

## Components
Dashboard collections show actual recent entries and counts. Organisation create/join forms open inline and explain shared access. Organisation overview lists groups and members; separate routes hold management, group homes, and member portfolios. Roles are server-enforced. Admins create groups with descriptions on the management page and invite current organisation members from group details. A group home leads with its description, then a names-only Group Head and member roster. Selecting a name opens that person’s selected group work; selecting your own name opens the sharing checklist. Members can also self-join from the overview. Projects display real cover photos or a quiet labelled fallback. Front-facing certificate books open a two-page reader; Escape returns focus to the book. Profile settings use Personal, Contact, and Security tabs.

## Do's and Don'ts
Do preserve generous spacing and restrained accents. Do keep private account details out of member portfolios. Do provide keyboard focus, loading, error, disabled, and empty states. Don't add decorative dashboards, floating badges, moving form surfaces, or fake project previews.
