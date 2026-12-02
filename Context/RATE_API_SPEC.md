# Rate Management API Specification

Frontend → Backend API contracts for the procurement workspace rate input, recording, and request workflows.

---

## 0. Rate Addition Paths (How Rates Enter the System)

There are **5 distinct paths** for adding rates, spread across 3 pages. Each path serves a different business scenario and supports different rate types.

### Summary

| # | Path | Page | Rate Types Created | Inquiry Linked? | Who |
|---|------|------|--------------------|-----------------|-----|
| 1 | Independent manual creation | RecordRate | Tariff, Contracted, NAC | No | Procurement / Admin |
| 2 | Bulk tariff upload | RecordRate | Tariff only | No | Procurement / Admin |
| 3 | Manual rate for inquiry | RateCheck (procurement) | Spot, FAK, Special | Yes (`inq_id`) | Procurement |
| 4 | CS/Sales rate check → Procurement response | RateCheck (both variants) | Selection only (CS); Spot/FAK/Special (Proc) | Yes (via rate request) | CS/Sales → Procurement |
| 5 | Adhoc rate on schedule | Schedules | Adhoc | No | Any (Schedules page access) |

### Rate Type × Path Matrix

| Rate Type | Path 1 (RecordRate) | Path 2 (Bulk) | Path 3 (RateCheck) | Path 5 (Schedules) |
|-----------|---------------------|---------------|---------------------|---------------------|
| Tariff | Manual | Excel upload | — | — |
| Contracted | Manual | — | — | — |
| NAC | Manual | — | — | — |
| Spot (Vessel) | — | — | Manual entry | — |
| FAK | — | — | Manual entry | — |
| Special | — | — | Manual entry | — |
| Adhoc | — | — | — | Modal entry |

**Pattern:** RecordRate handles "reference" rate types (Tariff/Contracted/NAC) — published liner rates not tied to inquiries. RateCheck handles "inquiry-specific" rate types (Spot/FAK/Special) — sourced by procurement for a specific shipment request.

---

### Path 1: Independent Manual Rate Creation

**Page:** RecordRate (`record-rate`)
**Entry point:** Sidebar nav → "Record Rate", or Workspace "+" button on `proc-rates` step
**Access:** Procurement and Admin only

Three sub-tabs create standalone rates with no inquiry linkage:

#### 1a. Tariff Rate

```
POST /rates/tariff-rates        (one call per container row)
```

**Form sections:**
- **Carrier & Service:** Liner (required), Trade Lane, Salesperson
- **Route:** Origin, Destination, Free Time, Service Lane
- **Validity:** Valid From, Valid To
- **Container Rates:** Dynamic array — Container Type, Max Weight, Rate (required), Currency
- **Notes:** Note, Analysis Note

**Payload (per container):**
```json
{
  "lin_id": 3,
  "tr_ln_id": 1,
  "updated_by": 6,
  "salesperson": 6,
  "origin": "LKCMB",
  "destination": "NLRTM",
  "valid_from": "2024-12-01",
  "valid_to": "2024-12-31",
  "max_weight": 28000,
  "container_type": "40HC",
  "rate": 1200,
  "currency": "USD",
  "free_time": "14",
  "note": "...",
  "special_remark": "..."
}
```

#### 1b. Contracted Rate

```
POST /rates/contracted-rates    (one call per container row)
```

**Extra fields vs Tariff:** Contract Reference, Contracted TUs, Sales Person, CS Person, Applicable Customers (multi-select tag input → resolved to `client_ids[]`)

**Payload (per container):**
```json
{
  "lin_id": 3,
  "tr_ln_id": 1,
  "contract_ref_id": "CTR-2024-001",
  "valid_from": "2024-12-01",
  "valid_to": "2024-12-31",
  "contracted_volume": 50,
  "container_type": "40HC",
  "updated_by": 6,
  "origin": "LKCMB",
  "destination": "NLRTM",
  "rate": 1100,
  "currency": "USD",
  "emp_id_sales": 6,
  "emp_id_cs": 6,
  "free_time": "14",
  "max_weight": 28000,
  "note": "...",
  "special_remark": "...",
  "client_ids": [5, 12]
}
```

**Special logic:** `client_ids` resolved from customer names via `dbClientList` lookup.

#### 1c. NAC Rate

```
POST /rates/nac-rates           (one call per container row)
```

**Extra fields vs Tariff:** NAC Reference No, Customer Name (→ resolved to `cli_id`), Contracted TUs

**Payload (per container):**
```json
{
  "cli_id": 5,
  "lin_id": 3,
  "tr_ln_id": 1,
  "nac_ref_id": "NAC-2024-001",
  "origin": "LKCMB",
  "destination": "NLRTM",
  "valid_from": "2024-12-01",
  "valid_to": "2024-12-31",
  "container_type": "40HC",
  "rate": 950,
  "currency": "USD",
  "contracted_volume": 100,
  "emp_id_sales": 6,
  "emp_id_cs": 6,
  "free_time": "14",
  "max_weight": 28000,
  "note": "...",
  "special_remark": "..."
}
```

---

### Path 2: Bulk Tariff Upload

**Page:** RecordRate (`record-rate`) — "Tariff Rate" tab → Entry Mode toggle → "Excel Upload"
**Access:** Procurement and Admin only
**Liner filter:** Only ONE, PIL, LAEC, Standardized liners available for bulk upload

**Step 1 — Configuration:** Select Liner, Month (1-12), Year

**Step 2 — Upload:** `.xlsx` / `.xls` file with columns: Origin, Destination, Container Type, Rate, Currency, Free Time, Max Weight, Note

**Step 3 — Preview:**
```
POST /rates/tariff-rates/preview     (multipart/form-data)
```
Returns parsed rows + skipped rows + unknown_count for user review.

**Step 4 — Commit:**
```
POST /rates/tariff-rates/bulk
```

**Payload:**
```json
{
  "lin_id": 3,
  "month": 12,
  "year": 2024,
  "rows": [
    {
      "origin": "LKCMB", "destination": "NLRTM", "liner": "Maersk",
      "container_type": "40HC", "rate": 1200, "currency": "USD",
      "valid_from": "2024-12-01", "valid_to": "2024-12-31",
      "free_time": "14", "max_weight": "28000", "note": ""
    }
  ]
}
```

**Response:** `{ "created": 15 }`

---

### Path 3: Manual Rate Creation for an Inquiry

**Page:** RateCheck (`variant='procurement'`)
**Entry point:** Workspace `proc-rates` step → "Check INTTRA Rates" action on inquiry
**Access:** Procurement only

Procurement opens an inquiry that was escalated to them (or they're checking rates for). They see:
1. Existing DB rates matching the inquiry route/container
2. Schedules CS/Sales attached to the rate request
3. Aggregate schedule+rate pivot table

Procurement switches to "Manual Entry" mode and creates inquiry-linked rates:

#### Spot Rate (Vessel-by-Vessel)

```
POST /rates/vessel-rates        (one call per container row)
```

**Extra fields vs standalone:** `inq_id` (from inquiry), Vessel Name, Voyage, ETA, ETD, FCL Open Date/Time, FCL Cut Date/Time, Is Cancelled + Cancellation Reason/Fee, Surcharges array, `schedule_id` (optional — links to ocean schedule row)

**Payload (per container):**
```json
{
  "inq_id": 42,
  "lin_id": 3,
  "voyage": "V123",
  "vessel_name": "EVER GIVEN",
  "eta": "2024-12-25",
  "etd": "2024-12-20",
  "rate": 1200,
  "currency": "USD",
  "fcl_opening": "2024-12-20T14:30:00",
  "fcl_cutoff": "2024-12-23T17:00:00",
  "origin": "LKCMB",
  "destination": "NLRTM",
  "tr_ln_id": 1,
  "container_type": "40HC",
  "volume": 10,
  "free_days": "14",
  "max_weight": 28000,
  "note": "...",
  "special_remark": "...",
  "issold": false,
  "iscancelled": false,
  "cancellationreason": "",
  "cancellationfee": 0,
  "surcharges": [
    { "rate_id": 0, "type": "BAF", "amt": 150, "currency": "USD" }
  ],
  "schedule_id": 7
}
```

#### FAK Rate

```
POST /rates/fak-rates           (one call per container row)
```

Same as standalone FAK but with `inq_id`, optional `surcharges[]`, and optional `schedule_id`.

#### Special Rate

```
POST /rates/special-rates       (one call per container row)
```

Same as standalone Special but with `inq_id`, `com_id` (commodity from inquiry), optional `surcharges[]`, and optional `schedule_id`.

**Submit flow:** After creating rates, procurement clicks "Send Rate Brief to Sales":
```
PATCH /rate-requests/{request_id}/proc
```
Bundles all created rate IDs + aggregate pivot selections as options:
```json
{
  "is_given": true,
  "remark": "Rate brief ready",
  "options": [
    { "rate_type": "vessel_by_vessel_rate", "rate_id": 42, "schedule_id": 7 },
    { "rate_type": "fak_rates", "rate_id": 18 }
  ]
}
```
This advances the inquiry workflow to `quotation-prep`.

---

### Path 4: CS/Sales Rate Check → Procurement Response

This is the full end-to-end rate request workflow connecting CS/Sales and Procurement.

```
CS/Sales opens inquiry at rate-check stage
         │
         ▼
   RateCheck (variant='cs-sales')
   - Auto-fetches DB rates matching route/container
   - Auto-fetches enriched schedule+rates
         │
    ┌────┴──────────────────────────┐
    │                               │
    ▼                               ▼
  Found suitable rates         No suitable rates
    │                               │
    │  POST /rate-requests          │  POST /rate-requests
    │  { is_given: true,            │  { is_given: false,
    │    selected_schedules }       │    selected_schedules }
    │                               │
    │  POST /rate-requests/         │  Workflow → procurement-request
    │    {id}/options  (each rate)  │
    │                               │
    ▼                               ▼
  quotation-prep              Procurement picks up
                                    │
                              RateCheck (variant='procurement')
                              - Sees CS schedules
                              - Creates Spot/FAK/Special (Path 3)
                                    │
                              PATCH /rate-requests/{id}/proc
                              { is_given: true, options: [...] }
                                    │
                                    ▼
                              quotation-prep
```

**CS/Sales does NOT create rates** — they only select from existing DB rates and schedules. Rate creation is exclusively Procurement's responsibility.

**Key API calls in sequence:**

| Step | Actor | Endpoint | Purpose |
|------|-------|----------|---------|
| 1 | CS | `POST /rate-requests` | Create request (is_given=true or false) |
| 2 | CS | `POST /rate-requests/{id}/options` | Link selected rates (if is_given=true) |
| 3 | Proc | `GET /rate-requests/incoming` | See pending requests |
| 4 | Proc | `GET /inquiries/schedules/aggregate-rates` | See CS schedules + matching rates |
| 5 | Proc | `POST /rates/vessel-rates` (or fak/special) | Create new rates |
| 6 | Proc | `PATCH /rate-requests/{id}/proc` | Submit brief with all options |

---

### Path 5: Adhoc Rate on Schedule

**Page:** Schedules (`schedules`) — "Search Schedules" tab
**Entry point:** After searching ocean schedules via INTTRA, each schedule row has an "Add Rate" action
**Access:** Any user with Schedules page access

Creates a schedule + rate pair atomically (backend rolls back both on failure):

```
POST /rates/adhoc-rates
```

**Form fields (modal):** Rate in USD, Valid From, Valid To, TEUs, Remark

**Payload:**
```json
{
  "schedule": {
    "scac": "MAEU",
    "lin_id": 3,
    "service_name": "Asia-Europe Express",
    "vessel_name": "EVER GIVEN",
    "voyage_number": "V123",
    "origin_unloc": "LKCMB",
    "destination_unloc": "NLRTM",
    "origin_departure_date": "2024-12-20",
    "destination_arrival_date": "2024-12-25",
    "total_duration": 25,
    "schedule_type": "direct"
  },
  "adhoc_rate": {
    "rate": 1200,
    "valid_from": "2024-12-01T00:00:00",
    "valid_to": "2024-12-31T00:00:00",
    "teus": 10,
    "remark": "optional note"
  }
}
```

**Edit/Delete:**
- `PATCH /rates/adhoc-rates/{adhoc_id}` — update rate/validity/teus/remark
- `DELETE /rates/adhoc-rates/{adhoc_id}` — remove adhoc rate

**Special logic:** `lin_id` resolved from SCAC code via `scacToLinId` lookup map. No inquiry linkage.

---

## 1. Rate Creation Endpoints

### 1.1 Vessel / Spot Rate

```
POST /rates/vessel-rates
```

**Frontend function:** `apiCreateVesselRate()` (api.ts:1019)
**Called from:** RateCheck.tsx — "Spot Rate" tab

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `inq_id` | `number` | Yes | Inquiry ID |
| `lin_id` | `number` | Yes | Liner ID (FK to `liners.lin_id`) |
| `voyage` | `string` | Yes | Voyage number |
| `vessel_name` | `string` | Yes | Vessel name |
| `eta` | `string` | Yes | ISO date `"2024-12-25"` |
| `etd` | `string` | Yes | ISO date `"2024-12-20"` |
| `rate` | `number` | Yes | Rate amount |
| `currency` | `string` | Yes | `"USD"`, `"EUR"`, etc. |
| `fcl_opening` | `string` | Yes | ISO datetime `"2024-12-20T14:30:00"` |
| `fcl_cutoff` | `string` | Yes | ISO datetime `"2024-12-23T17:00:00"` |
| `origin` | `string` | Yes | Port / UNLOC code |
| `destination` | `string` | Yes | Port / UNLOC code |
| `tr_ln_id` | `number` | Yes | Trade lane ID (default: `1`) |
| `container_type` | `string` | Yes | `"20GP"`, `"40GP"`, `"40HC"`, `"20RF"`, `"40RF"`, `"20FR"`, `"40FR"`, `"20OT"`, `"40OT"`, `"TANKER"` |
| `volume` | `number` | Yes | TEU count (default: `1`) |
| `free_days` | `string` | No | Free detention days |
| `max_weight` | `number` | No | kg |
| `note` | `string` | No | General notes |
| `special_remark` | `string` | No | Special remarks |
| `issold` | `boolean` | No | Sold flag |
| `iscancelled` | `boolean` | No | Cancellation flag |
| `cancellationreason` | `string` | No | Reason for cancellation |
| `cancellationfee` | `number` | No | Cancellation fee amount |
| `surcharges` | `Surcharge[]` | No | See Surcharge structure below |
| `schedule_id` | `number` | No | Link to ocean schedule row |

**Response:**
```json
{ "sr_id": 42 }
```
⚠️ **Bug:** Backend returns `sr_id` (`rates.py:40`) but frontend expects `srid`. See issue #1 in section 8.1.

---

### 1.2 FAK (Freight All Kinds) Rate

```
POST /rates/fak-rates
```

**Frontend function:** `apiCreateFakRate()` (api.ts:1023)
**Called from:** RateCheck.tsx — "FAK" tab

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `lin_id` | `number` | Yes | Liner ID |
| `tr_ln_id` | `number` | Yes | Trade lane ID |
| `inq_id` | `number` | Yes | Inquiry ID |
| `valid_from` | `string` | Yes | ISO datetime `"2024-12-01T00:00:00"` |
| `valid_to` | `string` | Yes | ISO datetime `"2024-12-31T00:00:00"` |
| `volume` | `number` | Yes | TEU count (default: `1`) |
| `container_type` | `string` | Yes | Container type code |
| `origin` | `string` | Yes | Port / UNLOC |
| `destination` | `string` | Yes | Port / UNLOC |
| `rate` | `number` | Yes | Rate amount |
| `currency` | `string` | Yes | Currency code |
| `free_time` | `string` | No | Free detention days |
| `max_weight` | `number` | No | kg |
| `note` | `string` | No | |
| `special_remark` | `string` | No | |
| `issold` | `boolean` | No | Sold flag |
| `surcharges` | `Surcharge[]` | No | |
| `schedule_id` | `number` | No | Link to ocean schedule |

**Response:**
```json
{ "fak_id": 17 }
```

---

### 1.3 Special Rate

```
POST /rates/special-rates
```

**Frontend function:** `apiCreateSpecialRate()` (api.ts:1027)
**Called from:** RateCheck.tsx — "Special Rate" tab

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `lin_id` | `number` | Yes | Liner ID |
| `tr_ln_id` | `number` | Yes | Trade lane ID |
| `inq_id` | `number` | Yes | Inquiry ID |
| `com_id` | `number` | Yes | Commodity ID (from inquiry `com_ids[0]`) |
| `valid_from` | `string` | Yes | ISO datetime |
| `valid_to` | `string` | Yes | ISO datetime |
| `rate` | `number` | Yes | Rate amount |
| `origin` | `string` | Yes | Port / UNLOC |
| `destination` | `string` | Yes | Port / UNLOC |
| `container_type` | `string` | Yes | Container type code |
| `volume` | `number` | Yes | TEU count |
| `currency` | `string` | Yes | Currency code |
| `free_days` | `string` | No | Free detention days |
| `max_weight` | `number` | No | kg |
| `note` | `string` | No | |
| `special_remark` | `string` | No | |
| `issold` | `boolean` | No | |
| `surcharges` | `Surcharge[]` | No | |
| `schedule_id` | `number` | No | |

**Response:**
```json
{ "sprid": 8 }
```

---

### 1.4 Tariff Rate

```
POST /rates/tariff-rates
```

**Frontend function:** `apiCreateTariffRate()` (api.ts:977)
**Called from:** RecordRate.tsx — "Tariff Rate" tab

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `lin_id` | `number` | **Yes**⚠️ | Liner ID — DB is `NOT NULL`; Pydantic requires it despite spec saying optional |
| `tr_ln_id` | `number` | Yes | Trade lane ID (default: `1`) |
| `updated_by` | `number` | Yes | Employee ID |
| `salesperson` | `number` | Yes | Salesperson employee ID |
| `origin` | `string` | Yes | Port / UNLOC |
| `destination` | `string` | Yes | Port / UNLOC |
| `valid_from` | `string` | **Yes**⚠️ | ISO date — Pydantic requires it; DB column is nullable |
| `valid_to` | `string` | **Yes**⚠️ | ISO date — Pydantic requires it; DB column is nullable |
| `max_weight` | `number` | **Yes**⚠️ | kg — Pydantic requires it; DB column is nullable |
| `container_type` | `string` | **Yes**⚠️ | Pydantic requires `Literal[...]`; DB column is nullable |
| `rate` | `number` | Yes | Rate amount (string from form, converted) |
| `currency` | `string` | Yes | Currency code |
| `free_time` | `string` | No | Free detention days |
| `note` | `string` | No | |
| `special_remark` | `string` | No | |

**Response:** `Record<string, unknown>` (includes `tar_id`)

---

### 1.5 Contracted Rate

```
POST /rates/contracted-rates
```

**Frontend function:** `apiCreateContractedRate()` (api.ts:1011)
**Called from:** RecordRate.tsx — "Contracted" tab

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `lin_id` | `number` | No | Liner ID |
| `tr_ln_id` | `number` | Yes | Trade lane ID |
| `contract_ref_id` | `string` | **Yes**⚠️ | Contract reference — Pydantic requires it; DB column is nullable |
| `valid_from` | `string` | No | ISO date |
| `valid_to` | `string` | No | ISO date |
| `contracted_volume` | `number` | **Yes**⚠️ | TEU commitment — Pydantic requires it; DB column is nullable |
| `container_type` | `string` | No | |
| `updated_by` | `number` | Yes | Employee ID |
| `origin` | `string` | Yes | Port / UNLOC |
| `destination` | `string` | Yes | Port / UNLOC |
| `rate` | `number` | Yes | Rate amount |
| `currency` | `string` | Yes | Currency code |
| `emp_id_sales` | `number` | Yes | Sales employee ID |
| `emp_id_cs` | `number` | Yes | CS employee ID |
| `free_time` | `string` | No | |
| `max_weight` | `number` | No | kg |
| `note` | `string` | No | |
| `special_remark` | `string` | No | |
| `client_ids` | `number[]` | No | Applicable customer IDs |

**Response:** `Record<string, unknown>` (includes `crate_id`)

---

### 1.6 NAC Rate

```
POST /rates/nac-rates
```

**Frontend function:** `apiCreateNacRate()` (api.ts:1015)
**Called from:** RecordRate.tsx — "NAC" tab

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `cli_id` | `number` | **Yes**⚠️ | Customer ID — Pydantic requires it; DB column is nullable |
| `lin_id` | `number` | No | Liner ID |
| `tr_ln_id` | `number` | Yes | Trade lane ID |
| `nac_ref_id` | `string` | **Yes**⚠️ | NAC reference — Pydantic requires it; DB column is nullable |
| `origin` | `string` | Yes | Port / UNLOC |
| `destination` | `string` | Yes | Port / UNLOC |
| `valid_from` | `string` | No | ISO date |
| `valid_to` | `string` | No | ISO date |
| `container_type` | `string` | No | |
| `rate` | `number` | Yes | Rate amount |
| `currency` | `string` | Yes | Currency code |
| `contracted_volume` | `number` | **Yes**⚠️ | TEU commitment — Pydantic requires it; DB column is nullable |
| `emp_id_sales` | `number` | Yes | Sales employee ID |
| `emp_id_cs` | `number` | Yes | CS employee ID |
| `free_time` | `string` | No | |
| `max_weight` | `number` | No | kg |
| `note` | `string` | No | |
| `special_remark` | `string` | No | |

**Response:** `Record<string, unknown>` (includes `nac_id`)

---

### 1.7 Adhoc Rate (with Schedule)

```
POST /rates/adhoc-rates
```

**Frontend function:** `apiCreateAdhocRate()` (api.ts:1380)
**Atomic:** Inserts both schedule and rate; rolls back both on failure.

**Payload:**
```json
{
  "schedule": { /* OceanSchedule — see section 5 */ },
  "adhoc_rate": {
    "rate": 1200,
    "valid_from": "2024-12-01T00:00:00",
    "valid_to": "2024-12-31T00:00:00",
    "teus": 10,
    "remark": "optional note"
  }
}
```

**Response:**
```json
{ "adhoc_id": 5, "schedule_id": 42 }
```

---

## 2. Rate Update Endpoint

### 2.1 Polymorphic Rate Patch

```
PATCH /rates/{type}-rates/{id}
```

**Frontend function:** `apiUpdateRate(rateId, data)` (api.ts:930)
**Rate ID format:** `"type:id"` (e.g. `"vessel:42"`, `"tariff:17"`)

The frontend routes to the correct endpoint and maps field names per type:

| Frontend Field | Tariff | Contracted | NAC | Vessel | FAK | Special |
|----------------|--------|------------|-----|--------|-----|---------|
| `remark` | → `note` | → `note` | → `note` | → `note` | → `note` | → `note` |
| `is_sold` | *stripped* | kept | kept | → `issold` | → `issold` | → `isSold` |
| `departure_date` | — | — | — | → `etd` | — | — |

**Known discrepancy:** Special rate uses camelCase `isSold` while Vessel/FAK use `issold`. Tariff has no `is_sold` column at all.

---

### 2.2 Adhoc Rate Patch

```
PATCH /rates/adhoc-rates/{adhoc_id}
```

**Frontend function:** `apiPatchAdhocRate()` (api.ts:1432)

| Field | Type | Notes |
|-------|------|-------|
| `rate` | `number` | |
| `valid_from` | `string` | ISO datetime |
| `valid_to` | `string` | ISO datetime |
| `teus` | `number` | |
| `remark` | `string` | |

---

## 3. Rate Query Endpoints

### 3.1 Unified Rate Fetch (All Types)

```
GET /rates/tariff-rates        → TariffRaw[]
GET /rates/nac-rates           → NacRaw[]
GET /rates/contracted-rates    → ContractedRaw[]
GET /rates/vessel-rates        → VesselRaw[]
GET /rates/fak-rates           → FakRaw[]
GET /rates/special-rates       → SpecialRaw[]
```

**Frontend function:** `apiFetchAllRates()` (api.ts:903)
All 6 endpoints are called in parallel. Results are merged into `UnifiedRate[]` with liner/trade-lane names resolved client-side from `/liners` and `/trade-lanes`.

**Backend raw row shapes:**

```typescript
TariffRaw     { tar_id, lin_id, tr_ln_id, origin, destination, valid_from, valid_to, iwe, container_type, rate, currency, note }
NacRaw        { nac_id, lin_id, tr_ln_id, cli_id, origin, destination, valid_from, valid_to, iwe, container_type, rate, currency, note }
ContractedRaw { crate_id, lin_id, tr_ln_id, origin, destination, valid_from, valid_to, iwe, container_type, rate, currency, note }
VesselRaw     { srid, tr_ln_id, vessel_name, etd, fcl_opening, fcl_cutoff, origin, destination, iwe, container_type, rate, currency, issold, note }
FakRaw        { fak_id, lin_id, tr_ln_id, origin, destination, valid_from, valid_to, iwe, container_type, rate, currency, issold, note }
SpecialRaw    { sprid, lin_id, tr_ln_id, origin, destination, valid_from, valid_to, iwe, container_type, rate, currency, issold, note }
```

**Frontend normalised shape (`UnifiedRate`):**

| Field | Type | Notes |
|-------|------|-------|
| `id` | `string` | `"tariff:42"`, `"vessel:17"`, etc. |
| `source_type` | `RateSourceType` | `"Contracted"` \| `"FAK"` \| `"Spot"` \| `"Tariff Rate"` \| `"NAC"` \| `"Special"` |
| `liner_name` | `string \| null` | Resolved from `lin_id` via `/liners` |
| `origin` | `string \| null` | |
| `destination` | `string \| null` | |
| `container_type` | `string \| null` | |
| `rate` | `number \| null` | |
| `currency` | `string` | |
| `valid_from` | `string \| null` | For vessel: mapped from `fcl_opening` |
| `valid_to` | `string \| null` | For vessel: mapped from `fcl_cutoff` |
| `trade_lane` | `string \| null` | Resolved from `tr_ln_id` via `/trade-lanes` |
| `vessel_name` | `string \| null` | Vessel rates only |
| `departure_date` | `string \| null` | Vessel rates only (from `etd`) |
| `is_sold` | `boolean \| null` | Vessel/FAK/Special only |
| `service_scope` | `string \| null` | `"Import"` \| `"Export"` \| `"Within"` (from DB column `iwe`) |
| `client_name` | `string \| null` | NAC only (not resolved) |
| `employee_name` | `string \| null` | Not resolved |
| `commodity_name` | `string \| null` | Special only (not resolved) |
| `commodity_type` | `string \| null` | Special only (not resolved) |
| `remark` | `string \| null` | From DB column `note` |

---

### 3.2 Rate Search

```
GET /rates/search?origin=LKCMB&destination=NLRTM&container_type=40HC&liner_name=Maersk&rate_type=tariff
```

**Frontend function:** `apiSearchRates()` (api.ts:826)

| Query Param | Type | Required |
|-------------|------|----------|
| `origin` | `string` | No |
| `destination` | `string` | No |
| `container_type` | `string` | No |
| `liner_name` | `string` | No |
| `rate_type` | `string` | No |

**Response:** `RateRecord[]`

```typescript
{
  id: number
  liner_name: string
  origin: string
  destination: string
  container_type: string
  rate_type: string       // "monthly" | "contracted" | "spot"
  amount: number
  currency: string
  valid_from: string
  valid_to: string
  source_system: string
}
```

---

### 3.3 Delete Adhoc Rate

```
DELETE /rates/adhoc-rates/{adhoc_id}
```

**Frontend function:** `apiDeleteAdhocRate()` (api.ts:1437)

---

## 4. Rate Request Workflow Endpoints

### 4.1 Create Rate Request

```
POST /rate-requests
```

**Frontend function:** `apiCreateRateRequest()` (api.ts:1089)
**Called by:** CS/Sales (escalate to procurement or complete themselves)

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `inq_id` | `number` | Yes | Inquiry ID |
| `emp_id_requested` | `number` | Yes | Employee ID |
| `is_given` | `boolean` | No | `true` if CS completed; `false` if escalating |
| `remark` | `string` | Yes | Description |
| `selected_schedules` | `SchedulePayload[]` | No | See section 5 |

**Response:**
```json
{
  "request_id": 10,
  "emp_id_requested": 6,
  "is_given": false,
  "remark": "Escalated to Procurement..."
}
```

---

### 4.2 Patch Rate Request (CS)

```
PATCH /rate-requests/{request_id}/cs
```

**Frontend function:** `apiPatchRateRequestCs()` (api.ts:1103)

| Field | Type | Required |
|-------|------|----------|
| `is_given` | `boolean` | No |
| `remark` | `string` | Yes |
| `selected_schedules` | `SchedulePayload[]` | No |

---

### 4.3 Patch Rate Request (Procurement)

```
PATCH /rate-requests/{request_id}/proc
```

**Frontend function:** `apiPatchRateRequestProc()` (api.ts:1115)
**Atomic:** Replaces all options in one call (old options deleted, new ones inserted).

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `is_given` | `boolean` | No | Set `true` to mark complete |
| `remark` | `string` | Yes | |
| `options` | `Option[]` | No | Bundled rate selections |

**Option structure:**
```json
{
  "rate_type": "vessel_by_vessel_rate",
  "rate_id": 42,
  "schedule_id": 7
}
```

---

### 4.4 Add Rate Request Option

```
POST /rate-requests/{request_id}/options
```

**Frontend function:** `apiAddRateRequestOption()` (api.ts:1158)
**Side effect:** Backend auto-advances workflow to `quotation_prep`.

| Field | Type | Required |
|-------|------|----------|
| `request_id` | `number` | Yes |
| `rate_type` | `string` | Yes |
| `rate_id` | `number` | Yes |
| `schedule_id` | `number` | No |

**Rate type mapping (frontend → backend key):**

| Frontend Type | Backend `rate_type` Value |
|---------------|--------------------------|
| Tariff | `tariff_rates` |
| NAC | `nac` |
| Contracted | `contracted_rates` |
| Vessel/Spot | `vessel_by_vessel_rate` |
| FAK | `fak_rates` |
| Special | `special_rate` |

**Response:**
```json
{
  "option_id": 5,
  "request_id": 10,
  "rate_type": "vessel_by_vessel_rate",
  "rate_id": 42
}
```

---

### 4.5 Patch Rate Request Option

```
PATCH /rate-requests/{request_id}/options/{option_id}
```

**Frontend function:** `apiPatchRateRequestOption()` (api.ts:1168)

| Field | Type |
|-------|------|
| `updated_by` | `number` |
| `rate_type` | `string` |
| `rate_id` | `number` |

---

### 4.6 Delete Rate Request Option

```
DELETE /rate-requests/{request_id}/options/{option_id}
```

**Frontend function:** `apiDeleteRateRequestOption()` (api.ts:1177)
**Side effect:** If last option removed, backend rolls workflow back to `escalated_to_procurement`.

---

### 4.7 Fetch Incoming Rate Requests (Procurement)

```
GET /rate-requests/incoming
```

**Frontend function:** `apiGetIncomingRateRequests()` (api.ts:1129)

**Response:** `IncomingRateRequest[]`

```typescript
{
  request_id: number
  inq_id: number
  emp_id_requested: number
  is_given: boolean
  remark: string | null
  created_at: string
  schedule_ids: number[]          // linked schedule IDs for aggregate rate lookup
}
```

---

### 4.8 Fetch Completed Rate Requests (Quotation Prep)

```
GET /rate-requests/completed-for-quoting
```

**Frontend function:** `apiFetchCompletedRateRequests()` (api.ts:1186)

**Response:**
```json
{
  "requests": [
    {
      "request_id": 10,
      "inq_id": 5,
      "remark": "...",
      "created_at": "2024-12-25T10:30:00Z",
      "options": [
        {
          "option_id": 5,
          "rate_type": "vessel_by_vessel_rate",
          "rate_id": 42,
          "rate": {
            "rate_id": 42,
            "lin_id": 3,
            "origin": "LKCMB",
            "destination": "NLRTM",
            "container_type": "40HC",
            "rate": 1200,
            "currency": "USD",
            "valid_from": "2024-12-01",
            "valid_to": "2024-12-31",
            "vessel_name": "EVER GIVEN",
            "voyage": "V123",
            "eta": "2024-12-25",
            "etd": "2024-12-20",
            "free_days": 14,
            "max_weight": 28000,
            "note": "Good rate",
            "special_remark": null
          },
          "service_name": "Asia-Europe Express",
          "vessel_name": "EVER GIVEN",
          "voyage_number": "V123",
          "etd_pol": "2024-12-20",
          "eta_pod": "2024-12-25",
          "bk_cutoff": "2024-12-18T17:00:00",
          "schedule_id": 7
        }
      ],
      "schedules": [7],
      "schedule_details": [ /* OceanSchedule objects */ ]
    }
  ]
}
```

---

### 4.9 Aggregate Schedule Rates

```
GET /inquiries/schedules/aggregate-rates?cli_id=5&schedule_ids=7,8,9&request_id=10
```

**Frontend function:** `apiGetAggregateScheduleRates()` (api.ts:1134)

| Query Param | Type | Required |
|-------------|------|----------|
| `cli_id` | `number` | Yes |
| `schedule_ids` | `string` | Yes | Comma-separated IDs |
| `request_id` | `number` | Yes |

**Response:** `Record<string, AggregateScheduleEntry>`

---

### 4.10 Delete Rate Request

```
DELETE /rate-requests/{request_id}
```

**Frontend function:** `apiDeleteRateRequest()` (api.ts:1124)

---

## 5. Shared Structures

### 5.1 Surcharge

Used in Vessel, FAK, and Special rate creation.

```json
{
  "rate_id": 0,
  "type": "BAF",
  "amt": 150.00,
  "currency": "USD"
}
```

`rate_id` is a placeholder — backend overrides it with the newly created rate's ID.

**Available surcharge types:** `BAF`, `CAF`, `THC`, `PSS`, `GRI`, `EBS`, `ISPS`, `Documentation Fee`, `Seal Fee`, `VGM Fee`, `Inland Haulage`, `Wharfage`, `CFS Charge`, `Bill of Lading Fee`, `DDC`, `ORC`

---

### 5.2 SchedulePayload

Attached to rate requests when schedules are selected.

```typescript
{
  scac: string | null
  lin_id?: number | null
  service_name: string | null
  vessel_name: string | null
  voyage_number: string | null
  origin_unloc: string | null
  origin_city_name: string | null
  destination_unloc: string | null
  destination_city_name: string | null
  origin_departure_date: string | null
  destination_arrival_date: string | null
  terminal_cutoff: string | null
  bk_cutoff: string | null
  si_cutoff: string | null
  vgm_cutoff: string | null
  total_duration: number | null
  schedule_type: string | null
  legs: string | null
}
```

---

### 5.3 Container Types

Standard container types used across all rate forms:

`20GP`, `40GP`, `40HC`, `20RF`, `40RF`, `20FR`, `40FR`, `20OT`, `40OT`

Vessel/Spot rates additionally support: `TANKER`

---

## 6. Bulk Tariff Operations

### 6.1 Preview Bulk Tariff Upload

```
POST /rates/tariff-rates/preview
Content-Type: multipart/form-data
```

**Frontend function:** `apiPreviewBulkTariffRates(file)` (api.ts:999)

Uploads a spreadsheet file. Returns parsed rows for user review before commit.

**Response:**
```json
{
  "rows": [
    {
      "origin": "LKCMB",
      "destination": "NLRTM",
      "liner": "Maersk",
      "container_type": "40HC",
      "rate": 1200,
      "currency": "USD",
      "valid_from": "2024-12-01",
      "valid_to": "2024-12-31",
      "free_time": "14",
      "max_weight": "28000",
      "note": ""
    }
  ],
  "skipped": ["Row 5: missing origin"],
  "unknown_count": 2
}
```

---

### 6.2 Commit Bulk Tariff Upload

```
POST /rates/tariff-rates/bulk
```

**Frontend function:** `apiBulkCreateTariffRates()` (api.ts:1002)

| Field | Type | Required |
|-------|------|----------|
| `lin_id` | `number` | Yes |
| `month` | `number` | Yes |
| `year` | `number` | Yes |
| `rows` | `BulkTariffPreviewRow[]` | Yes |

**Response:**
```json
{ "created": 15 }
```

---

## 7. Lookup Endpoints (Supporting)

| Endpoint | Method | Frontend Function | Returns |
|----------|--------|-------------------|---------|
| `/liners` | GET | `apiGetLiners()` | `LinerRecord[]` |
| `/trade-lanes` | GET | `apiGetTradeLanes()` | `TradeLaneRecord[]` |
| `/ports` | GET | `apiGetPorts()` | `PortRecord[]` |
| `/employees` | GET | `apiGetEmployeesDb()` | `EmployeeRecord[]` |
| `/auth/employees?dept=X` | GET | `apiGetAuthEmployees(dept)` | `EmployeeRecord[]` |
| `/clients/clients` | GET | `apiGetClientsDb()` | `ClientRecord[]` |

---

## 8. Known Discrepancies & Bugs

### 8.1 Breaking Issues (runtime errors or frontend failures)

| # | Issue | Backend Location | Details | Impact |
|---|-------|-----------------|---------|--------|
| 1 | **Vessel rate response key mismatch** | `rates.py:40` | Backend returns `{ "sr_id": 42 }` but spec/frontend expects `{ "srid": 42 }`. Frontend reads `data.srid` → `undefined`. | Breaks `PATCH /rate-requests/{id}/proc` options flow — vessel `rate_id` is never captured. |
| 2 | **SpecialRatePatch `isSold` casing** | `rate_types.py:171` | Pydantic PATCH model uses `isSold` (camelCase). DB column is `issold` (lowercase, `schema.sql:853`). `sql.Identifier("isSold")` produces `"isSold"` in SQL — Postgres treats quoted identifiers as case-sensitive → `UndefinedColumn` error. SpecialRateNew (line 148) correctly uses `issold`, so creation works; only PATCH is broken. | Special rate PATCH fails with Postgres error. |
| 3 | **FAK router path param misnamed** | `router.py:220,228` | `@router.patch("/fak-rates/{srid}")` and `@router.delete("/fak-rates/{srid}")` — param named `srid` but used as `fak_id` internally. Functionally works (integer is extracted from URL regardless), but Swagger docs show param as `srid`. | Confusing API docs; no runtime breakage. |

### 8.2 Model Strictness Issues (backend rejects what spec says is optional)

The spec marks these fields as optional, but the Pydantic models declare them as required (no `Optional` / no default). If the frontend omits any, backend returns 422.

**Tariff (`TarrifNew`):**

| Field | Spec Says | Pydantic Model | DB Column |
|-------|-----------|----------------|-----------|
| `lin_id` | Optional | **Required** (`int`) | `NOT NULL` |
| `valid_from` | Optional | **Required** (`date`) | nullable |
| `valid_to` | Optional | **Required** (`date`) | nullable |
| `max_weight` | Optional (default 0) | **Required** (`int`) | nullable |
| `container_type` | Optional | **Required** (`Literal[...]`) | nullable |

**Contracted (`ContractNew`):**

| Field | Spec Says | Pydantic Model | DB Column |
|-------|-----------|----------------|-----------|
| `contract_ref_id` | Optional | **Required** (`str`) | nullable |
| `contracted_volume` | Optional | **Required** (`int`) | nullable |

**NAC (`NACNew`):**

| Field | Spec Says | Pydantic Model | DB Column |
|-------|-----------|----------------|-----------|
| `cli_id` | Optional | **Required** (`int`) | nullable |
| `nac_ref_id` | Optional | **Required** (`str`) | nullable |
| `contracted_volume` | Optional | **Required** (`int`) | nullable |

**Resolution:** Either update Pydantic models to `Optional[T] = None` for nullable DB columns, or update the spec/frontend to always send these fields.

### 8.3 Silent Data Loss (no error, data dropped)

| # | Issue | Details |
|---|-------|---------|
| 7 | **Adhoc rate schedule extra fields** | Frontend sends `total_duration`, `schedule_type`, `legs` in the schedule object. `OceanSchedule` Pydantic model and `ocean_schedule` DB table don't have these columns. Pydantic v2 silently ignores extra fields by default → values are dropped without error. |

### 8.4 Field Mapping Discrepancies (working but confusing)

| Issue | Details |
|-------|---------|
| `is_sold` naming | Vessel/FAK use `issold`, Special uses `isSold` (camelCase), Tariff has no `is_sold` column. Frontend `apiUpdateRate()` maps per-type. |
| `note` vs `remark` | Backend column is `note`; frontend displays as `remark`. Mapped in `apiUpdateRate()`. |
| `etd` vs `departure_date` | Backend vessel column is `etd`; frontend uses `departure_date`. Mapped in `apiUpdateRate()`. |
| Vessel `valid_from`/`valid_to` | Vessel rates have no validity dates; frontend maps `fcl_opening` → `valid_from`, `fcl_cutoff` → `valid_to`. |
| `iwe` → `service_scope` | Backend column `iwe` stores `"Import"` / `"Export"` / `"Within"`; frontend displays as `service_scope`. |
| Employee IDs hardcoded | `updated_by`, `salesperson`, `emp_id_sales`, `emp_id_cs` are currently hardcoded to `6` in beta. |

---

## 9. Workflow Sequence

```
CS/Sales creates inquiry
        │
        ▼
    Rate Check page
        │
   ┌────┴────────────────────┐
   │                         │
   ▼                         ▼
 CS completes              CS escalates to
 rate check                procurement
   │                         │
   │  apiCreateRateRequest   │  apiCreateRateRequest
   │  (is_given=true)        │  (is_given=false)
   │                         │
   │  apiAddRateRequestOption│         ▼
   │  (for each rate)        │  Procurement sees in
   │                         │  apiGetIncomingRateRequests
   ▼                         │
 quotation_prep              │  Creates Vessel/FAK/Special
                             │  rates manually
                             │
                             │  apiPatchRateRequestProc
                             │  (is_given=true, options=[...])
                             │
                             ▼
                         quotation_prep
```
