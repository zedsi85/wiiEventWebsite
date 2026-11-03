# Database schema reference

Generated from the migrations in `supabase/migrations` (110 tables, 4 views, 69 enums). Regenerate with `node scripts/db/schema-doc.mjs > docs/database/SCHEMA.md`.

Conventions: UUID primary keys, `timestamptz` in UTC, `numeric(14,3)` money (TND millimes), explicit status enums, `created_by/updated_by` actor columns, row-level security forced on every table (policies use `app.has_permission()`), audit triggers on sensitive tables.

## Enums

- `acceptance_method`: EMAIL, SIGNED_DOCUMENT, VERBAL, PORTAL, PURCHASE_ORDER, OTHER
- `account_type`: BANK, CASH, MOBILE_MONEY, OTHER
- `allocation_status`: ALLOCATED, PICKED, CHECKED_OUT, RETURNED, CANCELLED
- `asset_condition`: NEW, GOOD, FAIR, POOR, DAMAGED
- `asset_status`: IN_STOCK, CHECKED_OUT, IN_MAINTENANCE, DAMAGED, LOST, RETIRED
- `assignment_status`: PLANNED, CONFIRMED, COMPLETED, CANCELLED
- `availability_kind`: AVAILABLE, UNAVAILABLE, LEAVE, SICK, TRAINING
- `budget_status`: DRAFT, APPROVED, LOCKED
- `business_division`: RENTAL, EVENT_PRODUCTION
- `checklist_kind`: INSTALLATION, TECHNICAL, SAFETY, DISMANTLING, CUSTOM
- `checkout_status`: DRAFT, PICKING, COMPLETED, CANCELLED
- `cost_source`: EXPENSE, SUPPLIER_BILL, TIMESHEET, INTERNAL_EQUIPMENT, TRANSPORT, STAFF_ASSIGNMENT, OTHER
- `credit_note_status`: DRAFT, ISSUED, APPLIED, CANCELLED
- `customer_type`: INDIVIDUAL, COMPANY, AGENCY, VENUE, GOVERNMENT, OTHER
- `delivery_kind`: DELIVERY, PICKUP, TRANSFER
- `delivery_status`: PLANNED, LOADING, IN_TRANSIT, DELIVERED, RETURNING, RETURNED, CANCELLED
- `deposit_status`: PENDING, HELD, PARTIALLY_RETAINED, RETAINED, REFUNDED, WAIVED
- `deposit_transaction_type`: RECEIVED, RETAINED, REFUNDED, WAIVED, APPLIED_TO_INVOICE
- `document_kind`: PROPOSAL, QUOTATION, INVOICE, CREDIT_NOTE, CONTRACT, PICK_LIST, DELIVERY_NOTE, RETURN_NOTE, PURCHASE_ORDER, RECEIPT, OTHER
- `email_status`: QUEUED, SENT, FAILED, SKIPPED_NO_PROVIDER
- `event_brief_status`: NEW, REVIEWING, CONVERTED, DECLINED
- `event_project_status`: LEAD, BRIEFING, CONCEPT_DEVELOPMENT, PROPOSAL_PREPARATION, NEGOTIATION, APPROVED, PRE_PRODUCTION, PRODUCTION, EVENT_LIVE, DISMANTLING, FINANCIAL_CLOSURE, COMPLETED, CANCELLED, LOST
- `event_type`: CORPORATE, CONCERT, FESTIVAL, WEDDING, CONFERENCE, PRIVATE_PARTY, BRAND_ACTIVATION, PRODUCT_LAUNCH, EXHIBITION, OTHER
- `expense_status`: DRAFT, SUBMITTED, APPROVED, REJECTED, PAID
- `incident_severity`: LOW, MEDIUM, HIGH, CRITICAL
- `incident_status`: OPEN, IN_PROGRESS, RESOLVED
- `inspection_result`: OK, DAMAGED, MISSING, NEEDS_MAINTENANCE
- `invoice_kind`: STANDARD, DEPOSIT, FINAL, PROFORMA
- `invoice_status`: DRAFT, ISSUED, PARTIALLY_PAID, PAID, CANCELLED
- `lead_activity_type`: NOTE, CALL, EMAIL, MEETING, STATUS_CHANGE, TASK, SYSTEM
- `lead_source`: WEBSITE, REFERRAL, SOCIAL, PHONE, EMAIL, EVENT, PARTNER, OTHER
- `lead_status`: NEW, CONTACTED, QUALIFIED, PROPOSAL, NEGOTIATION, WON, LOST
- `maintenance_kind`: PREVENTIVE, REPAIR, INSPECTION, CALIBRATION
- `maintenance_status`: SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED
- `milestone_status`: PENDING, IN_PROGRESS, DONE, SKIPPED
- `movement_type`: RECEIPT, CHECKOUT, RETURN, TRANSFER_OUT, TRANSFER_IN, ADJUSTMENT, WRITE_OFF, MAINTENANCE_OUT, MAINTENANCE_IN
- `notification_channel`: IN_APP, EMAIL
- `notification_type`: RENTAL_REQUEST_NEW, EVENT_INQUIRY_NEW, QUOTATION_SENT, QUOTATION_ACCEPTED, ORDER_CONFIRMED, DELIVERY_UPCOMING, EQUIPMENT_RETURN, EVENT_UPCOMING, TASK_DEADLINE, PAYMENT_RECEIVED, OUTSTANDING_BALANCE, MAINTENANCE_ALERT, SYSTEM
- `payment_direction`: INBOUND, OUTBOUND
- `payment_method`: CASH, BANK_TRANSFER, CHEQUE, CARD_TERMINAL, ONLINE
- `payment_status`: PENDING, CONFIRMED, FAILED, REFUNDED, CANCELLED
- `price_rule_type`: VOLUME_DISCOUNT, DURATION_DISCOUNT, SEASONAL_ADJUSTMENT, CUSTOMER_TYPE_DISCOUNT
- `proposal_item_category`: EQUIPMENT, SERVICE, STAFF, SUPPLIER, LOGISTICS, VENUE, CATERING, ENTERTAINMENT, DECORATION, FEE, OTHER
- `proposal_version_status`: DRAFT, ISSUED, SUPERSEDED
- `purchase_order_status`: DRAFT, SENT, CONFIRMED, PARTIALLY_RECEIVED, RECEIVED, CANCELLED
- `quotation_status`: DRAFT, SENT, ACCEPTED, REJECTED, EXPIRED, CANCELLED, SUPERSEDED
- `rate_kind`: HOURLY, DAILY, EVENT
- `rental_delivery_kind`: DELIVERY, CUSTOMER_PICKUP, RETURN_PICKUP, CUSTOMER_RETURN
- `rental_incident_type`: DAMAGE, LOSS, LATE_RETURN, MISSING_ITEM, MALFUNCTION, OTHER
- `rental_order_status`: DRAFT, PENDING_APPROVAL, PENDING_PAYMENT, CONFIRMED, PREPARING, DISPATCHED, ACTIVE, RETURN_PENDING, COMPLETED, CANCELLED
- `rental_request_kind`: BOOKING, QUOTATION
- `rental_request_status`: NEW, REVIEWING, QUOTED, CONVERTED, DECLINED, CANCELLED
- `rental_return_status`: SCHEDULED, RECEIVED, INSPECTED, CLOSED
- `request_source`: WEBSITE, PHONE, EMAIL, WALK_IN, ADMIN, PARTNER
- `requirement_status`: REQUIRED, RESERVED, ORDERED, ALLOCATED, FULFILLED, CANCELLED
- `reservation_source`: RENTAL_ORDER, EVENT_PROJECT, MAINTENANCE, INTERNAL
- `reservation_status`: HELD, CONFIRMED, FULFILLED, RELEASED, EXPIRED
- `return_status`: OPEN, INSPECTED, CLOSED
- `staff_type`: EMPLOYEE, FREELANCER
- `supplier_bill_status`: DRAFT, RECEIVED, APPROVED, PARTIALLY_PAID, PAID, CANCELLED
- `task_priority`: LOW, MEDIUM, HIGH, URGENT
- `task_status`: TODO, IN_PROGRESS, BLOCKED, DONE, CANCELLED
- `timeline_kind`: LOAD_IN, SETUP, REHEARSAL, SOUNDCHECK, DOORS, SHOW, BREAK, SPEECH, DISMANTLE, LOAD_OUT, OTHER
- `timeline_status`: PLANNED, IN_PROGRESS, DONE, SKIPPED
- `timesheet_status`: DRAFT, SUBMITTED, APPROVED, REJECTED
- `tracking_type`: SERIALIZED, BULK
- `transaction_type`: PAYMENT_IN, PAYMENT_OUT, EXPENSE, SUPPLIER_PAYMENT, REFUND, DEPOSIT_IN, DEPOSIT_OUT, TRANSFER, ADJUSTMENT
- `transfer_status`: DRAFT, IN_TRANSIT, RECEIVED, CANCELLED
- `vehicle_status`: AVAILABLE, IN_USE, MAINTENANCE, RETIRED

## Tables

### audit_logs

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | bigint |  |  |
| occurred_at | timestamp with time zone |  | `now()` |
| actor_id | uuid | yes |  |
| actor_role | text | yes |  |
| table_name | text |  |  |
| row_id | text |  |  |
| operation | text |  |  |
| old_data | jsonb | yes |  |
| new_data | jsonb | yes |  |
| changed_columns | text[] | yes |  |
| request_id | text | yes |  |

### credit_note_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| credit_note_id | uuid |  |  |
| description | text |  |  |
| quantity | numeric |  | `1` |
| unit_price | numeric |  | `0` |
| discount_percent | numeric |  | `0` |
| discount_amount | numeric |  | `0` |
| tax_rate_id | uuid | yes |  |
| tax_rate_percent | numeric |  | `0` |
| gross | numeric |  | `0` |
| discount | numeric |  | `0` |
| net | numeric |  | `0` |
| tax | numeric |  | `0` |
| total | numeric |  | `0` |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### credit_notes

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| credit_note_number | text | yes |  |
| status | credit_note_status |  | `'DRAFT'::credit_note_status` |
| invoice_id | uuid |  |  |
| customer_id | uuid |  |  |
| currency | text |  | `'TND'::text` |
| issue_date | date | yes |  |
| reason | text |  |  |
| subtotal | numeric |  | `0` |
| discount_total | numeric |  | `0` |
| net_total | numeric |  | `0` |
| tax_total | numeric |  | `0` |
| total | numeric |  | `0` |
| document_id | uuid | yes |  |
| issued_at | timestamp with time zone | yes |  |
| issued_by | uuid | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### customer_addresses

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| customer_id | uuid |  |  |
| label | text | yes |  |
| line1 | text |  |  |
| line2 | text | yes |  |
| city | text |  |  |
| region | text | yes |  |
| postal_code | text | yes |  |
| country | text |  | `'TN'::text` |
| latitude | numeric | yes |  |
| longitude | numeric | yes |  |
| is_default | boolean |  | `false` |
| is_billing | boolean |  | `false` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### customer_contacts

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| customer_id | uuid |  |  |
| first_name | text |  |  |
| last_name | text |  | `''::text` |
| job_title | text | yes |  |
| email | citext | yes |  |
| phone | text | yes |  |
| mobile | text | yes |  |
| is_primary | boolean |  | `false` |
| receives_invoices | boolean |  | `false` |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### customer_documents

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| customer_id | uuid |  |  |
| title | text |  |  |
| kind | text |  | `'OTHER'::text` |
| storage_bucket | text |  | `'customer-files'::text` |
| storage_path | text |  |  |
| mime_type | text | yes |  |
| size_bytes | bigint | yes |  |
| uploaded_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### customer_notes

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| customer_id | uuid |  |  |
| body | text |  |  |
| is_pinned | boolean |  | `false` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### customers

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| customer_number | text |  |  |
| type | customer_type |  | `'COMPANY'::customer_type` |
| display_name | text |  |  |
| legal_name | text | yes |  |
| tax_id | text | yes |  |
| registration_number | text | yes |  |
| email | citext | yes |  |
| phone | text | yes |  |
| website | text | yes |  |
| industry | text | yes |  |
| preferred_language | text |  | `'fr'::text` |
| payment_terms_days | integer |  | `30` |
| credit_limit | numeric | yes |  |
| tags | text[] |  | `'{}'::text[]` |
| notes | text | yes |  |
| is_active | boolean |  | `true` |
| source | lead_source | yes |  |
| owner_id | uuid | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### deliveries

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| delivery_number | text |  |  |
| kind | delivery_kind |  | `'DELIVERY'::delivery_kind` |
| status | delivery_status |  | `'PLANNED'::delivery_status` |
| rental_order_id | uuid | yes |  |
| event_project_id | uuid | yes |  |
| transfer_id | uuid | yes |  |
| warehouse_id | uuid | yes |  |
| vehicle_id | uuid | yes |  |
| driver_id | uuid | yes |  |
| scheduled_window | tstzrange |  |  |
| address | jsonb | yes |  |
| contact_name | text | yes |  |
| contact_phone | text | yes |  |
| departed_at | timestamp with time zone | yes |  |
| arrived_at | timestamp with time zone | yes |  |
| completed_at | timestamp with time zone | yes |  |
| signature_path | text | yes |  |
| proof_photos | jsonb |  | `'[]'::jsonb` |
| checkout_id | uuid | yes |  |
| return_id | uuid | yes |  |
| distance_km | numeric | yes |  |
| cost | numeric |  | `0` |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### delivery_checklists

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| delivery_id | uuid |  |  |
| stage | text |  | `'LOADING'::text` |
| label | text |  |  |
| is_done | boolean |  | `false` |
| done_by | uuid | yes |  |
| done_at | timestamp with time zone | yes |  |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### delivery_incidents

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| delivery_id | uuid |  |  |
| severity | incident_severity |  | `'MEDIUM'::incident_severity` |
| title | text |  |  |
| description | text | yes |  |
| occurred_at | timestamp with time zone |  | `now()` |
| reported_by | uuid | yes |  |
| resolved_at | timestamp with time zone | yes |  |
| resolution | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### delivery_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| delivery_id | uuid |  |  |
| equipment_id | uuid |  |  |
| asset_id | uuid | yes |  |
| quantity | integer |  |  |
| loaded | boolean |  | `false` |
| delivered | boolean |  | `false` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### delivery_routes

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| delivery_id | uuid |  |  |
| sequence | integer |  | `1` |
| stop_label | text |  |  |
| address | jsonb | yes |  |
| planned_at | timestamp with time zone | yes |  |
| arrived_at | timestamp with time zone | yes |  |
| departed_at | timestamp with time zone | yes |  |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### deposit_transactions

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| rental_deposit_id | uuid |  |  |
| type | deposit_transaction_type |  |  |
| amount | numeric |  |  |
| payment_id | uuid | yes |  |
| invoice_id | uuid | yes |  |
| occurred_at | timestamp with time zone |  | `now()` |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### document_templates

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| code | text |  |  |
| kind | document_kind |  |  |
| name | text |  |  |
| description | text | yes |  |
| engine | text |  | `'REACT_PDF'::text` |
| config | jsonb |  | `'{}'::jsonb` |
| version | integer |  | `1` |
| is_active | boolean |  | `true` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### document_versions

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| document_id | uuid |  |  |
| version | integer |  |  |
| storage_path | text |  |  |
| size_bytes | bigint | yes |  |
| checksum | text | yes |  |
| notes | text | yes |  |
| generated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### documents

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| kind | document_kind |  | `'OTHER'::document_kind` |
| title | text |  |  |
| number | text | yes |  |
| entity_type | text | yes |  |
| entity_id | uuid | yes |  |
| customer_id | uuid | yes |  |
| storage_bucket | text |  | `'documents'::text` |
| storage_path | text |  |  |
| mime_type | text |  | `'application/pdf'::text` |
| size_bytes | bigint | yes |  |
| checksum | text | yes |  |
| current_version | integer |  | `1` |
| template_id | uuid | yes |  |
| is_confidential | boolean |  | `true` |
| metadata | jsonb |  | `'{}'::jsonb` |
| generated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### drivers

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| staff_type | staff_type |  |  |
| staff_id | uuid |  |  |
| license_number | text | yes |  |
| license_categories | text[] |  | `'{}'::text[]` |
| license_until | date | yes |  |
| phone | text | yes |  |
| is_active | boolean |  | `true` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### email_logs

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| to_email | text |  |  |
| cc | text[] | yes |  |
| subject | text |  |  |
| template | text | yes |  |
| status | email_status |  | `'QUEUED'::email_status` |
| provider | text | yes |  |
| provider_message_id | text | yes |  |
| error | text | yes |  |
| payload | jsonb |  | `'{}'::jsonb` |
| entity_type | text | yes |  |
| entity_id | uuid | yes |  |
| notification_id | uuid | yes |  |
| attempts | integer |  | `0` |
| sent_at | timestamp with time zone | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### employees

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| employee_number | text |  |  |
| profile_id | uuid | yes |  |
| first_name | text |  |  |
| last_name | text |  |  |
| email | citext | yes |  |
| phone | text | yes |  |
| job_title | text | yes |  |
| department | text | yes |  |
| employment_type | text |  | `'FULL_TIME'::text` |
| hire_date | date | yes |  |
| end_date | date | yes |  |
| hourly_cost | numeric | yes |  |
| daily_cost | numeric | yes |  |
| emergency_contact | jsonb | yes |  |
| is_active | boolean |  | `true` |
| notes | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### equipment

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| sku | text |  |  |
| name | text |  |  |
| slug | text |  |  |
| category_id | uuid |  |  |
| short_description | text | yes |  |
| description | text | yes |  |
| brand | text | yes |  |
| model | text | yes |  |
| tracking_type | tracking_type |  | `'BULK'::tracking_type` |
| unit | text |  | `'piece'::text` |
| replacement_value | numeric |  | `0` |
| internal_daily_cost | numeric | yes |  |
| weight_kg | numeric | yes |  |
| dimensions_cm | jsonb | yes |  |
| power_watts | integer | yes |  |
| specifications | jsonb |  | `'{}'::jsonb` |
| requires_operator | boolean |  | `false` |
| setup_minutes | integer |  | `0` |
| min_rental_days | integer |  | `1` |
| is_rentable | boolean |  | `true` |
| is_featured | boolean |  | `false` |
| is_active | boolean |  | `true` |
| tags | text[] |  | `'{}'::text[]` |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### equipment_attributes

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| equipment_id | uuid |  |  |
| name | text |  |  |
| value | text |  |  |
| unit | text | yes |  |
| sort_order | integer |  | `0` |

### equipment_categories

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| parent_id | uuid | yes |  |
| name | text |  |  |
| slug | text |  |  |
| description | text | yes |  |
| icon | text | yes |  |
| image_path | text | yes |  |
| sort_order | integer |  | `0` |
| is_active | boolean |  | `true` |
| default_internal_cost_percent | numeric | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### equipment_checkouts

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| checkout_number | text |  |  |
| source_type | reservation_source |  |  |
| source_id | uuid |  |  |
| warehouse_id | uuid |  |  |
| status | checkout_status |  | `'DRAFT'::checkout_status` |
| scheduled_at | timestamp with time zone | yes |  |
| checked_out_at | timestamp with time zone | yes |  |
| checked_out_by | uuid | yes |  |
| received_by_name | text | yes |  |
| received_by_signature_path | text | yes |  |
| delivery_id | uuid | yes |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### equipment_images

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| equipment_id | uuid |  |  |
| storage_bucket | text |  | `'equipment-images'::text` |
| storage_path | text |  |  |
| alt_text | text | yes |  |
| sort_order | integer |  | `0` |
| is_primary | boolean |  | `false` |
| width | integer | yes |  |
| height | integer | yes |  |
| size_bytes | bigint | yes |  |
| mime_type | text | yes |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### equipment_inspections

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| return_id | uuid | yes |  |
| allocation_id | uuid | yes |  |
| equipment_id | uuid |  |  |
| asset_id | uuid | yes |  |
| quantity_inspected | integer |  |  |
| quantity_ok | integer |  | `0` |
| quantity_damaged | integer |  | `0` |
| quantity_missing | integer |  | `0` |
| result | inspection_result |  | `'OK'::inspection_result` |
| condition | asset_condition | yes |  |
| damage_description | text | yes |  |
| repair_cost_estimate | numeric | yes |  |
| charge_to_customer | boolean |  | `false` |
| charge_amount | numeric | yes |  |
| photos | jsonb |  | `'[]'::jsonb` |
| inspected_by | uuid | yes |  |
| inspected_at | timestamp with time zone |  | `now()` |
| created_at | timestamp with time zone |  | `now()` |

### equipment_maintenance_records

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| equipment_id | uuid |  |  |
| asset_id | uuid | yes |  |
| warehouse_id | uuid |  |  |
| quantity | integer |  | `1` |
| kind | maintenance_kind |  | `'PREVENTIVE'::maintenance_kind` |
| status | maintenance_status |  | `'SCHEDULED'::maintenance_status` |
| scheduled_period | tstzrange |  |  |
| started_at | timestamp with time zone | yes |  |
| completed_at | timestamp with time zone | yes |  |
| reservation_id | uuid | yes |  |
| supplier_id | uuid | yes |  |
| cost | numeric | yes |  |
| description | text | yes |  |
| outcome | text | yes |  |
| performed_by | uuid | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### equipment_price_rules

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| name | text |  |  |
| rule_type | price_rule_type |  |  |
| equipment_id | uuid | yes |  |
| category_id | uuid | yes |  |
| customer_type | customer_type | yes |  |
| min_quantity | integer | yes |  |
| min_days | integer | yes |  |
| valid_from | date | yes |  |
| valid_to | date | yes |  |
| percent_adjustment | numeric |  |  |
| priority | integer |  | `100` |
| is_active | boolean |  | `true` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### equipment_pricing

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| equipment_id | uuid |  |  |
| currency | text |  | `'TND'::text` |
| daily_price | numeric |  |  |
| weekend_price | numeric | yes |  |
| weekly_price | numeric | yes |  |
| monthly_price | numeric | yes |  |
| deposit_amount | numeric |  | `0` |
| valid_from | date |  | `CURRENT_DATE` |
| valid_to | date | yes |  |
| is_active | boolean |  | `true` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### equipment_returns

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| return_number | text |  |  |
| source_type | reservation_source |  |  |
| source_id | uuid |  |  |
| warehouse_id | uuid |  |  |
| status | return_status |  | `'OPEN'::return_status` |
| returned_at | timestamp with time zone |  | `now()` |
| received_by | uuid | yes |  |
| returned_by_name | text | yes |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_briefs

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| brief_number | text |  |  |
| status | event_brief_status |  | `'NEW'::event_brief_status` |
| source | request_source |  | `'WEBSITE'::request_source` |
| customer_id | uuid | yes |  |
| lead_id | uuid | yes |  |
| contact_name | text |  |  |
| contact_email | citext | yes |  |
| contact_phone | text | yes |  |
| company_name | text | yes |  |
| customer_type | customer_type | yes |  |
| title | text |  |  |
| event_type | event_type |  | `'OTHER'::event_type` |
| event_date | date | yes |  |
| event_end_date | date | yes |  |
| start_time | time without time zone | yes |  |
| duration_hours | numeric | yes |  |
| location_name | text | yes |  |
| location_address | jsonb | yes |  |
| city | text | yes |  |
| venue_needed | boolean |  | `false` |
| expected_attendees | integer | yes |  |
| objectives | text | yes |  |
| creative_direction | text | yes |  |
| technical_requirements | text | yes |  |
| sound_requirements | text | yes |  |
| lighting_requirements | text | yes |  |
| led_requirements | text | yes |  |
| stage_requirements | text | yes |  |
| furniture_requirements | text | yes |  |
| catering_requirements | text | yes |  |
| entertainment_requirements | text | yes |  |
| estimated_budget | numeric | yes |  |
| currency | text |  | `'TND'::text` |
| reference_files | jsonb |  | `'[]'::jsonb` |
| notes | text | yes |  |
| internal_notes | text | yes |  |
| assigned_to | uuid | yes |  |
| converted_project_id | uuid | yes |  |
| declined_reason | text | yes |  |
| idempotency_key | text | yes |  |
| ip_address | text | yes |  |
| user_agent | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_budget_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| budget_id | uuid |  |  |
| category | proposal_item_category |  | `'OTHER'::proposal_item_category` |
| description | text |  |  |
| proposal_item_id | uuid | yes |  |
| equipment_id | uuid | yes |  |
| supplier_id | uuid | yes |  |
| quantity | numeric |  | `1` |
| unit | text |  | `'unit'::text` |
| estimated_unit_cost | numeric |  | `0` |
| estimated_cost | numeric |  | `0` |
| actual_cost | numeric |  | `0` |
| revenue | numeric |  | `0` |
| notes | text | yes |  |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_budgets

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| version | integer |  | `1` |
| status | budget_status |  | `'DRAFT'::budget_status` |
| source_version_id | uuid | yes |  |
| currency | text |  | `'TND'::text` |
| total_revenue | numeric |  | `0` |
| total_estimated_cost | numeric |  | `0` |
| total_actual_cost | numeric |  | `0` |
| expected_margin_percent | numeric |  | `0` |
| notes | text | yes |  |
| approved_at | timestamp with time zone | yes |  |
| approved_by | uuid | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_checklist_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| checklist_id | uuid |  |  |
| label | text |  |  |
| is_done | boolean |  | `false` |
| done_by | uuid | yes |  |
| done_at | timestamp with time zone | yes |  |
| notes | text | yes |  |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_checklists

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| kind | checklist_kind |  | `'CUSTOM'::checklist_kind` |
| title | text |  |  |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_equipment_requirements

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| proposal_item_id | uuid | yes |  |
| equipment_id | uuid |  |  |
| warehouse_id | uuid | yes |  |
| quantity | integer |  |  |
| starts_at | timestamp with time zone |  |  |
| ends_at | timestamp with time zone |  |  |
| status | requirement_status |  | `'REQUIRED'::requirement_status` |
| internal_cost | numeric |  | `0` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_incidents

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| severity | incident_severity |  | `'MEDIUM'::incident_severity` |
| status | incident_status |  | `'OPEN'::incident_status` |
| title | text |  |  |
| description | text | yes |  |
| occurred_at | timestamp with time zone |  | `now()` |
| reported_by | uuid | yes |  |
| resolved_at | timestamp with time zone | yes |  |
| resolution | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_milestones

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| kind | text |  | `'CUSTOM'::text` |
| title | text |  |  |
| description | text | yes |  |
| due_at | timestamp with time zone | yes |  |
| status | milestone_status |  | `'PENDING'::milestone_status` |
| sort_order | integer |  | `0` |
| completed_at | timestamp with time zone | yes |  |
| completed_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_project_activity_logs

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | bigint |  |  |
| project_id | uuid |  |  |
| type | text |  | `'NOTE'::text` |
| message | text |  |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### event_project_contacts

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| name | text |  |  |
| role | text |  | `'CLIENT'::text` |
| phone | text | yes |  |
| email | text | yes |  |
| is_emergency | boolean |  | `false` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_project_documents

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| document_id | uuid | yes |  |
| title | text |  |  |
| kind | text |  | `'OTHER'::text` |
| storage_bucket | text |  | `'documents'::text` |
| storage_path | text |  |  |
| mime_type | text | yes |  |
| size_bytes | bigint | yes |  |
| uploaded_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### event_projects

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_number | text |  |  |
| status | event_project_status |  | `'LEAD'::event_project_status` |
| customer_id | uuid |  |  |
| contact_id | uuid | yes |  |
| brief_id | uuid | yes |  |
| lead_id | uuid | yes |  |
| title | text |  |  |
| event_type | event_type |  | `'OTHER'::event_type` |
| description | text | yes |  |
| starts_at | timestamp with time zone | yes |  |
| ends_at | timestamp with time zone | yes |  |
| setup_starts_at | timestamp with time zone | yes |  |
| dismantle_ends_at | timestamp with time zone | yes |  |
| venue_name | text | yes |  |
| venue_address | jsonb | yes |  |
| city | text | yes |  |
| expected_attendees | integer | yes |  |
| project_manager_id | uuid | yes |  |
| sales_owner_id | uuid | yes |  |
| warehouse_id | uuid | yes |  |
| currency | text |  | `'TND'::text` |
| approved_proposal_id | uuid | yes |  |
| approved_version_id | uuid | yes |  |
| contract_value | numeric |  | `0` |
| estimated_cost | numeric |  | `0` |
| actual_cost | numeric |  | `0` |
| internal_notes | text | yes |  |
| risk_notes | text | yes |  |
| approved_at | timestamp with time zone | yes |  |
| approved_by | uuid | yes |  |
| closed_at | timestamp with time zone | yes |  |
| cancelled_at | timestamp with time zone | yes |  |
| cancellation_reason | text | yes |  |
| lost_reason | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_proposal_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| version_id | uuid |  |  |
| section_id | uuid | yes |  |
| category | proposal_item_category |  | `'OTHER'::proposal_item_category` |
| description | text |  |  |
| equipment_id | uuid | yes |  |
| supplier_id | uuid | yes |  |
| staff_role | text | yes |  |
| quantity | numeric |  | `1` |
| duration | numeric |  | `1` |
| unit | text |  | `'unit'::text` |
| unit_cost | numeric |  | `0` |
| unit_price | numeric |  | `0` |
| discount_percent | numeric |  | `0` |
| discount_amount | numeric |  | `0` |
| tax_rate_id | uuid | yes |  |
| tax_rate_percent | numeric |  | `0` |
| gross | numeric |  | `0` |
| discount | numeric |  | `0` |
| net | numeric |  | `0` |
| tax | numeric |  | `0` |
| total | numeric |  | `0` |
| total_cost | numeric |  | `0` |
| margin_percent | numeric |  | `0` |
| is_optional | boolean |  | `false` |
| sort_order | integer |  | `0` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_proposal_sections

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| version_id | uuid |  |  |
| title | text |  |  |
| description | text | yes |  |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_proposal_versions

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| proposal_id | uuid |  |  |
| version_number | integer |  |  |
| status | proposal_version_status |  | `'DRAFT'::proposal_version_status` |
| summary | text | yes |  |
| subtotal | numeric |  | `0` |
| discount_total | numeric |  | `0` |
| net_total | numeric |  | `0` |
| tax_total | numeric |  | `0` |
| total | numeric |  | `0` |
| total_cost | numeric |  | `0` |
| expected_profit | numeric |  | `0` |
| expected_margin_percent | numeric |  | `0` |
| document_id | uuid | yes |  |
| issued_at | timestamp with time zone | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_proposals

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| proposal_number | text |  |  |
| project_id | uuid |  |  |
| customer_id | uuid |  |  |
| status | quotation_status |  | `'DRAFT'::quotation_status` |
| current_version_id | uuid | yes |  |
| title | text |  |  |
| currency | text |  | `'TND'::text` |
| valid_until | date | yes |  |
| payment_terms | text | yes |  |
| terms_and_conditions | text | yes |  |
| notes | text | yes |  |
| internal_notes | text | yes |  |
| sent_at | timestamp with time zone | yes |  |
| sent_to_email | text | yes |  |
| accepted_at | timestamp with time zone | yes |  |
| accepted_by_name | text | yes |  |
| acceptance_method | acceptance_method | yes |  |
| acceptance_recorded_by | uuid | yes |  |
| acceptance_notes | text | yes |  |
| rejected_at | timestamp with time zone | yes |  |
| rejection_reason | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_staff_requirements

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| proposal_item_id | uuid | yes |  |
| role_title | text |  |  |
| skill_code | text | yes |  |
| headcount | integer |  | `1` |
| starts_at | timestamp with time zone |  |  |
| ends_at | timestamp with time zone |  |  |
| budgeted_cost | numeric |  | `0` |
| status | requirement_status |  | `'REQUIRED'::requirement_status` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_supplier_requirements

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| proposal_item_id | uuid | yes |  |
| supplier_id | uuid | yes |  |
| category | proposal_item_category |  | `'SUPPLIER'::proposal_item_category` |
| description | text |  |  |
| quantity | numeric |  | `1` |
| estimated_cost | numeric |  | `0` |
| purchase_order_id | uuid | yes |  |
| status | requirement_status |  | `'REQUIRED'::requirement_status` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_task_comments

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| task_id | uuid |  |  |
| body | text |  |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### event_tasks

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| milestone_id | uuid | yes |  |
| title | text |  |  |
| description | text | yes |  |
| status | task_status |  | `'TODO'::task_status` |
| priority | task_priority |  | `'MEDIUM'::task_priority` |
| category | text |  | `'PRODUCTION'::text` |
| assignee_id | uuid | yes |  |
| due_at | timestamp with time zone | yes |  |
| started_at | timestamp with time zone | yes |  |
| completed_at | timestamp with time zone | yes |  |
| estimated_hours | numeric | yes |  |
| is_event_day | boolean |  | `false` |
| sort_order | integer |  | `0` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### event_timeline_entries

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| project_id | uuid |  |  |
| kind | timeline_kind |  | `'OTHER'::timeline_kind` |
| title | text |  |  |
| starts_at | timestamp with time zone |  |  |
| ends_at | timestamp with time zone | yes |  |
| responsible_id | uuid | yes |  |
| status | timeline_status |  | `'PLANNED'::timeline_status` |
| notes | text | yes |  |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### expense_categories

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| code | text |  |  |
| name | text |  |  |
| parent_id | uuid | yes |  |
| is_active | boolean |  | `true` |
| created_at | timestamp with time zone |  | `now()` |

### expenses

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| expense_number | text |  |  |
| status | expense_status |  | `'DRAFT'::expense_status` |
| category_id | uuid | yes |  |
| description | text |  |  |
| amount | numeric |  |  |
| tax_amount | numeric |  | `0` |
| total | numeric | yes |  |
| currency | text |  | `'TND'::text` |
| expense_date | date |  | `CURRENT_DATE` |
| supplier_id | uuid | yes |  |
| event_project_id | uuid | yes |  |
| rental_order_id | uuid | yes |  |
| budget_item_id | uuid | yes |  |
| paid_from_account_id | uuid | yes |  |
| payment_id | uuid | yes |  |
| receipt_path | text | yes |  |
| submitted_by | uuid | yes |  |
| submitted_at | timestamp with time zone | yes |  |
| approved_by | uuid | yes |  |
| approved_at | timestamp with time zone | yes |  |
| paid_at | timestamp with time zone | yes |  |
| rejection_reason | text | yes |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### financial_accounts

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| code | text |  |  |
| name | text |  |  |
| type | account_type |  | `'BANK'::account_type` |
| currency | text |  | `'TND'::text` |
| bank_name | text | yes |  |
| iban | text | yes |  |
| bic | text | yes |  |
| opening_balance | numeric |  | `0` |
| is_default | boolean |  | `false` |
| is_active | boolean |  | `true` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### financial_transactions

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| account_id | uuid | yes |  |
| type | transaction_type |  |  |
| amount | numeric |  |  |
| currency | text |  | `'TND'::text` |
| occurred_at | timestamp with time zone |  | `now()` |
| reference_type | text | yes |  |
| reference_id | uuid | yes |  |
| description | text | yes |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### freelancers

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| freelancer_number | text |  |  |
| profile_id | uuid | yes |  |
| first_name | text |  |  |
| last_name | text |  |  |
| email | citext | yes |  |
| phone | text | yes |  |
| specialty | text | yes |  |
| company_name | text | yes |  |
| tax_id | text | yes |  |
| daily_rate | numeric | yes |  |
| hourly_rate | numeric | yes |  |
| currency | text |  | `'TND'::text` |
| rating | numeric | yes |  |
| city | text | yes |  |
| is_active | boolean |  | `true` |
| notes | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### idempotency_keys

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| key | text |  |  |
| scope | text |  |  |
| request_hash | text |  |  |
| response_status | integer | yes |  |
| response_body | jsonb | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| expires_at | timestamp with time zone |  | `(now() + '24:00:00'::interval)` |

### inventory_allocations

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| reservation_id | uuid |  |  |
| asset_id | uuid | yes |  |
| quantity | integer |  |  |
| quantity_returned | integer |  | `0` |
| status | allocation_status |  | `'ALLOCATED'::allocation_status` |
| checkout_id | uuid | yes |  |
| return_id | uuid | yes |  |
| allocated_by | uuid | yes |  |
| allocated_at | timestamp with time zone |  | `now()` |
| checked_out_at | timestamp with time zone | yes |  |
| returned_at | timestamp with time zone | yes |  |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### inventory_assets

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| equipment_id | uuid |  |  |
| warehouse_id | uuid |  |  |
| location_id | uuid | yes |  |
| asset_tag | text |  |  |
| serial_number | text | yes |  |
| status | asset_status |  | `'IN_STOCK'::asset_status` |
| condition | asset_condition |  | `'GOOD'::asset_condition` |
| purchase_date | date | yes |  |
| purchase_price | numeric | yes |  |
| supplier_name | text | yes |  |
| warranty_until | date | yes |  |
| last_inspection_at | timestamp with time zone | yes |  |
| next_maintenance_at | date | yes |  |
| hours_used | numeric |  | `0` |
| notes | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### inventory_balances

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| equipment_id | uuid |  |  |
| warehouse_id | uuid |  |  |
| quantity_total | integer |  | `0` |
| quantity_on_hand | integer |  | `0` |
| updated_at | timestamp with time zone |  | `now()` |

### inventory_movements

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| equipment_id | uuid |  |  |
| warehouse_id | uuid |  |  |
| asset_id | uuid | yes |  |
| movement_type | movement_type |  |  |
| quantity | integer |  |  |
| counterpart_warehouse_id | uuid | yes |  |
| reference_type | text | yes |  |
| reference_id | uuid | yes |  |
| unit_cost | numeric | yes |  |
| reason | text | yes |  |
| occurred_at | timestamp with time zone |  | `now()` |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### inventory_reservations

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| equipment_id | uuid |  |  |
| warehouse_id | uuid |  |  |
| asset_id | uuid | yes |  |
| quantity | integer |  |  |
| period | tstzrange |  |  |
| status | reservation_status |  | `'HELD'::reservation_status` |
| source_type | reservation_source |  |  |
| source_id | uuid |  |  |
| source_line_id | uuid | yes |  |
| expires_at | timestamp with time zone | yes |  |
| notes | text | yes |  |
| released_at | timestamp with time zone | yes |  |
| release_reason | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### inventory_transfer_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| transfer_id | uuid |  |  |
| equipment_id | uuid |  |  |
| asset_id | uuid | yes |  |
| quantity | integer |  |  |

### inventory_transfers

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| transfer_number | text |  |  |
| from_warehouse_id | uuid |  |  |
| to_warehouse_id | uuid |  |  |
| status | transfer_status |  | `'DRAFT'::transfer_status` |
| shipped_at | timestamp with time zone | yes |  |
| received_at | timestamp with time zone | yes |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### invoice_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| invoice_id | uuid |  |  |
| description | text |  |  |
| equipment_id | uuid | yes |  |
| quantity | numeric |  | `1` |
| unit | text |  | `'unit'::text` |
| unit_price | numeric |  | `0` |
| discount_percent | numeric |  | `0` |
| discount_amount | numeric |  | `0` |
| tax_rate_id | uuid | yes |  |
| tax_rate_percent | numeric |  | `0` |
| gross | numeric |  | `0` |
| discount | numeric |  | `0` |
| net | numeric |  | `0` |
| tax | numeric |  | `0` |
| total | numeric |  | `0` |
| source_type | text | yes |  |
| source_id | uuid | yes |  |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### invoices

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| invoice_number | text | yes |  |
| draft_reference | text |  | `('DRAFT-'::text \|\| substr((gen_random_uuid())::text, 1, 8)` |
| kind | invoice_kind |  | `'STANDARD'::invoice_kind` |
| status | invoice_status |  | `'DRAFT'::invoice_status` |
| division | business_division |  |  |
| customer_id | uuid |  |  |
| contact_id | uuid | yes |  |
| rental_order_id | uuid | yes |  |
| event_project_id | uuid | yes |  |
| currency | text |  | `'TND'::text` |
| issue_date | date | yes |  |
| due_date | date | yes |  |
| subtotal | numeric |  | `0` |
| discount_total | numeric |  | `0` |
| net_total | numeric |  | `0` |
| tax_total | numeric |  | `0` |
| total | numeric |  | `0` |
| paid_total | numeric |  | `0` |
| credited_total | numeric |  | `0` |
| balance_due | numeric | yes |  |
| payment_terms | text | yes |  |
| notes | text | yes |  |
| internal_notes | text | yes |  |
| billing_address | jsonb | yes |  |
| customer_snapshot | jsonb | yes |  |
| document_id | uuid | yes |  |
| issued_at | timestamp with time zone | yes |  |
| issued_by | uuid | yes |  |
| paid_at | timestamp with time zone | yes |  |
| cancelled_at | timestamp with time zone | yes |  |
| cancellation_reason | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### lead_activities

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| lead_id | uuid |  |  |
| type | lead_activity_type |  | `'NOTE'::lead_activity_type` |
| body | text | yes |  |
| from_status | lead_status | yes |  |
| to_status | lead_status | yes |  |
| occurred_at | timestamp with time zone |  | `now()` |
| due_at | timestamp with time zone | yes |  |
| done_at | timestamp with time zone | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### leads

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| lead_number | text |  |  |
| division | business_division |  |  |
| status | lead_status |  | `'NEW'::lead_status` |
| source | lead_source |  | `'OTHER'::lead_source` |
| title | text |  |  |
| customer_id | uuid | yes |  |
| contact_name | text | yes |  |
| contact_email | citext | yes |  |
| contact_phone | text | yes |  |
| company_name | text | yes |  |
| event_date | date | yes |  |
| estimated_value | numeric | yes |  |
| currency | text |  | `'TND'::text` |
| probability | integer | yes |  |
| description | text | yes |  |
| owner_id | uuid | yes |  |
| lost_reason | text | yes |  |
| converted_rental_request_id | uuid | yes |  |
| converted_event_project_id | uuid | yes |  |
| next_action_at | timestamp with time zone | yes |  |
| closed_at | timestamp with time zone | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### notification_preferences

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| user_id | uuid |  |  |
| type | notification_type |  |  |
| in_app | boolean |  | `true` |
| email | boolean |  | `true` |
| updated_at | timestamp with time zone |  | `now()` |

### notifications

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| type | notification_type |  | `'SYSTEM'::notification_type` |
| recipient_id | uuid |  |  |
| title | text |  |  |
| body | text | yes |  |
| entity_type | text | yes |  |
| entity_id | uuid | yes |  |
| url | text | yes |  |
| dedupe_key | text | yes |  |
| is_read | boolean |  | `false` |
| read_at | timestamp with time zone | yes |  |
| email_requested | boolean |  | `false` |
| email_log_id | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### numbering_sequences

Gap-free per-kind, per-year document numbering (invoices, quotations, orders, …).

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| kind | text |  |  |
| year | integer |  |  |
| prefix | text |  |  |
| next_value | integer |  | `1` |
| padding | integer |  | `5` |

### payment_allocations

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| payment_id | uuid |  |  |
| invoice_id | uuid | yes |  |
| supplier_bill_id | uuid | yes |  |
| amount | numeric |  |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### payments

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| payment_number | text |  |  |
| direction | payment_direction |  | `'INBOUND'::payment_direction` |
| status | payment_status |  | `'CONFIRMED'::payment_status` |
| method | payment_method |  | `'BANK_TRANSFER'::payment_method` |
| amount | numeric |  |  |
| currency | text |  | `'TND'::text` |
| account_id | uuid | yes |  |
| customer_id | uuid | yes |  |
| supplier_id | uuid | yes |  |
| rental_order_id | uuid | yes |  |
| event_project_id | uuid | yes |  |
| rental_deposit_id | uuid | yes |  |
| received_at | timestamp with time zone |  | `now()` |
| reference | text | yes |  |
| provider | text |  | `'manual'::text` |
| provider_reference | text | yes |  |
| allocated_total | numeric |  | `0` |
| notes | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| recorded_by | uuid | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### permissions

Granular permission codes: <domain>.<resource>.<action>, <domain>.* or *.

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| code | text |  |  |
| domain | text | yes |  |
| description | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### profiles

One row per auth user. Mirrors auth.users; holds business profile data.

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  |  |
| email | citext |  |  |
| full_name | text |  | `''::text` |
| phone | text | yes |  |
| avatar_url | text | yes |  |
| job_title | text | yes |  |
| is_active | boolean |  | `true` |
| locale | text |  | `'fr'::text` |
| timezone | text |  | `'Africa/Tunis'::text` |
| last_seen_at | timestamp with time zone | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### project_cost_allocations

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| event_project_id | uuid | yes |  |
| rental_order_id | uuid | yes |  |
| budget_item_id | uuid | yes |  |
| source_type | cost_source |  |  |
| source_id | uuid | yes |  |
| category | text | yes |  |
| description | text | yes |  |
| amount | numeric |  |  |
| currency | text |  | `'TND'::text` |
| occurred_at | timestamp with time zone |  | `now()` |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### purchase_order_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| purchase_order_id | uuid |  |  |
| rate_card_id | uuid | yes |  |
| description | text |  |  |
| category | proposal_item_category |  | `'SUPPLIER'::proposal_item_category` |
| quantity | numeric |  |  |
| unit | text |  | `'unit'::text` |
| unit_cost | numeric |  |  |
| discount_percent | numeric |  | `0` |
| discount_amount | numeric |  | `0` |
| tax_rate_id | uuid | yes |  |
| tax_rate_percent | numeric |  | `0` |
| gross | numeric |  | `0` |
| discount | numeric |  | `0` |
| net | numeric |  | `0` |
| tax | numeric |  | `0` |
| total | numeric |  | `0` |
| received_quantity | numeric |  | `0` |
| budget_item_id | uuid | yes |  |
| sort_order | integer |  | `0` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### purchase_orders

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| po_number | text |  |  |
| supplier_id | uuid |  |  |
| status | purchase_order_status |  | `'DRAFT'::purchase_order_status` |
| event_project_id | uuid | yes |  |
| rental_order_id | uuid | yes |  |
| supplier_requirement_id | uuid | yes |  |
| currency | text |  | `'TND'::text` |
| subtotal | numeric |  | `0` |
| discount_total | numeric |  | `0` |
| net_total | numeric |  | `0` |
| tax_total | numeric |  | `0` |
| total | numeric |  | `0` |
| expected_delivery_at | timestamp with time zone | yes |  |
| delivery_address | jsonb | yes |  |
| payment_terms | text | yes |  |
| notes | text | yes |  |
| internal_notes | text | yes |  |
| sent_at | timestamp with time zone | yes |  |
| confirmed_at | timestamp with time zone | yes |  |
| received_at | timestamp with time zone | yes |  |
| cancelled_at | timestamp with time zone | yes |  |
| approved_by | uuid | yes |  |
| document_id | uuid | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rate_limits

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| bucket | text |  |  |
| window_start | timestamp with time zone |  |  |
| hits | integer |  | `0` |

### rental_deliveries

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| order_id | uuid |  |  |
| kind | rental_delivery_kind |  | `'DELIVERY'::rental_delivery_kind` |
| delivery_id | uuid | yes |  |
| scheduled_at | timestamp with time zone | yes |  |
| address | jsonb | yes |  |
| contact_name | text | yes |  |
| contact_phone | text | yes |  |
| status | text |  | `'PLANNED'::text` |
| completed_at | timestamp with time zone | yes |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rental_deposits

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| order_id | uuid |  |  |
| amount | numeric |  |  |
| currency | text |  | `'TND'::text` |
| status | deposit_status |  | `'PENDING'::deposit_status` |
| method | text | yes |  |
| received_at | timestamp with time zone | yes |  |
| payment_id | uuid | yes |  |
| retained_amount | numeric |  | `0` |
| refunded_amount | numeric |  | `0` |
| refund_payment_id | uuid | yes |  |
| settled_at | timestamp with time zone | yes |  |
| reason | text | yes |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rental_incidents

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| order_id | uuid |  |  |
| order_item_id | uuid | yes |  |
| inspection_id | uuid | yes |  |
| type | rental_incident_type |  |  |
| severity | incident_severity |  | `'MEDIUM'::incident_severity` |
| title | text |  |  |
| description | text | yes |  |
| quantity | integer | yes |  |
| charge_amount | numeric |  | `0` |
| charge_to_customer | boolean |  | `false` |
| invoiced | boolean |  | `false` |
| resolved_at | timestamp with time zone | yes |  |
| resolution | text | yes |  |
| occurred_at | timestamp with time zone |  | `now()` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rental_order_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| order_id | uuid |  |  |
| quotation_item_id | uuid | yes |  |
| equipment_id | uuid | yes |  |
| description | text |  |  |
| quantity | numeric |  |  |
| days | integer |  | `1` |
| daily_rate | numeric | yes |  |
| unit_price | numeric |  | `0` |
| discount_percent | numeric |  | `0` |
| discount_amount | numeric |  | `0` |
| tax_rate_id | uuid | yes |  |
| tax_rate_percent | numeric |  | `0` |
| gross | numeric |  | `0` |
| discount | numeric |  | `0` |
| net | numeric |  | `0` |
| tax | numeric |  | `0` |
| total | numeric |  | `0` |
| reserved_quantity | integer |  | `0` |
| dispatched_quantity | integer |  | `0` |
| returned_quantity | integer |  | `0` |
| sort_order | integer |  | `0` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rental_orders

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| order_number | text |  |  |
| quotation_id | uuid | yes |  |
| request_id | uuid | yes |  |
| customer_id | uuid |  |  |
| contact_id | uuid | yes |  |
| status | rental_order_status |  | `'DRAFT'::rental_order_status` |
| currency | text |  | `'TND'::text` |
| starts_at | timestamp with time zone |  |  |
| ends_at | timestamp with time zone |  |  |
| warehouse_id | uuid |  |  |
| delivery_required | boolean |  | `false` |
| delivery_address | jsonb | yes |  |
| subtotal | numeric |  | `0` |
| discount_total | numeric |  | `0` |
| net_total | numeric |  | `0` |
| tax_total | numeric |  | `0` |
| total | numeric |  | `0` |
| deposit_required | numeric |  | `0` |
| deposit_status | deposit_status |  | `'PENDING'::deposit_status` |
| payment_terms | text | yes |  |
| terms_and_conditions | text | yes |  |
| notes | text | yes |  |
| internal_notes | text | yes |  |
| owner_id | uuid | yes |  |
| confirmed_at | timestamp with time zone | yes |  |
| confirmed_by | uuid | yes |  |
| dispatched_at | timestamp with time zone | yes |  |
| activated_at | timestamp with time zone | yes |  |
| return_due_at | timestamp with time zone | yes |  |
| returned_at | timestamp with time zone | yes |  |
| completed_at | timestamp with time zone | yes |  |
| cancelled_at | timestamp with time zone | yes |  |
| cancellation_reason | text | yes |  |
| pick_list_document_id | uuid | yes |  |
| final_invoice_id | uuid | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rental_quotation_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| quotation_id | uuid |  |  |
| equipment_id | uuid | yes |  |
| description | text |  |  |
| quantity | numeric |  |  |
| days | integer |  | `1` |
| daily_rate | numeric | yes |  |
| unit_price | numeric |  | `0` |
| discount_percent | numeric |  | `0` |
| discount_amount | numeric |  | `0` |
| tax_rate_id | uuid | yes |  |
| tax_rate_percent | numeric |  | `0` |
| gross | numeric |  | `0` |
| discount | numeric |  | `0` |
| net | numeric |  | `0` |
| tax | numeric |  | `0` |
| total | numeric |  | `0` |
| is_optional | boolean |  | `false` |
| sort_order | integer |  | `0` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rental_quotations

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| quotation_number | text |  |  |
| request_id | uuid | yes |  |
| customer_id | uuid |  |  |
| contact_id | uuid | yes |  |
| status | quotation_status |  | `'DRAFT'::quotation_status` |
| version | integer |  | `1` |
| supersedes_id | uuid | yes |  |
| currency | text |  | `'TND'::text` |
| starts_at | timestamp with time zone |  |  |
| ends_at | timestamp with time zone |  |  |
| warehouse_id | uuid | yes |  |
| delivery_required | boolean |  | `false` |
| delivery_address | jsonb | yes |  |
| subtotal | numeric |  | `0` |
| discount_total | numeric |  | `0` |
| net_total | numeric |  | `0` |
| tax_total | numeric |  | `0` |
| total | numeric |  | `0` |
| deposit_amount | numeric |  | `0` |
| valid_until | date | yes |  |
| payment_terms | text | yes |  |
| terms_and_conditions | text | yes |  |
| notes | text | yes |  |
| internal_notes | text | yes |  |
| sent_at | timestamp with time zone | yes |  |
| sent_to_email | text | yes |  |
| accepted_at | timestamp with time zone | yes |  |
| accepted_by_name | text | yes |  |
| acceptance_method | acceptance_method | yes |  |
| acceptance_recorded_by | uuid | yes |  |
| rejected_at | timestamp with time zone | yes |  |
| rejection_reason | text | yes |  |
| document_id | uuid | yes |  |
| converted_order_id | uuid | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rental_request_items

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| request_id | uuid |  |  |
| equipment_id | uuid |  |  |
| quantity | integer |  |  |
| days | integer |  | `1` |
| unit_period_price | numeric |  | `0` |
| line_total | numeric |  | `0` |
| availability_ok | boolean | yes |  |
| notes | text | yes |  |
| sort_order | integer |  | `0` |

### rental_requests

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| request_number | text |  |  |
| kind | rental_request_kind |  | `'BOOKING'::rental_request_kind` |
| status | rental_request_status |  | `'NEW'::rental_request_status` |
| source | request_source |  | `'WEBSITE'::request_source` |
| customer_id | uuid | yes |  |
| lead_id | uuid | yes |  |
| contact_name | text |  |  |
| contact_email | citext | yes |  |
| contact_phone | text | yes |  |
| company_name | text | yes |  |
| customer_type | customer_type | yes |  |
| starts_at | timestamp with time zone |  |  |
| ends_at | timestamp with time zone |  |  |
| delivery_required | boolean |  | `false` |
| delivery_address | jsonb | yes |  |
| venue_name | text | yes |  |
| event_type | text | yes |  |
| notes | text | yes |  |
| internal_notes | text | yes |  |
| currency | text |  | `'TND'::text` |
| estimated_subtotal | numeric |  | `0` |
| estimated_total | numeric |  | `0` |
| assigned_to | uuid | yes |  |
| converted_quotation_id | uuid | yes |  |
| converted_order_id | uuid | yes |  |
| declined_reason | text | yes |  |
| idempotency_key | text | yes |  |
| ip_address | text | yes |  |
| user_agent | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### rental_returns

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| order_id | uuid |  |  |
| equipment_return_id | uuid | yes |  |
| status | rental_return_status |  | `'SCHEDULED'::rental_return_status` |
| scheduled_at | timestamp with time zone | yes |  |
| received_at | timestamp with time zone | yes |  |
| late_days | integer |  | `0` |
| late_fee | numeric |  | `0` |
| damage_charges | numeric |  | `0` |
| missing_charges | numeric |  | `0` |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### role_permissions

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| role_id | uuid |  |  |
| permission_id | uuid |  |  |

### roles

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| code | text |  |  |
| name | text |  |  |
| description | text | yes |  |
| is_system | boolean |  | `false` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### settings

Key/value configuration: company identity, defaults, numbering prefixes, policies.

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| key | text |  |  |
| value | jsonb |  |  |
| description | text | yes |  |
| is_public | boolean |  | `false` |
| updated_at | timestamp with time zone |  | `now()` |
| updated_by | uuid | yes |  |

### skills

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| code | text |  |  |
| name | text |  |  |
| category | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### staff_assignments

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| staff_type | staff_type |  |  |
| staff_id | uuid |  |  |
| event_project_id | uuid | yes |  |
| rental_order_id | uuid | yes |  |
| staff_requirement_id | uuid | yes |  |
| role_title | text |  |  |
| period | tstzrange |  |  |
| status | assignment_status |  | `'PLANNED'::assignment_status` |
| rate_kind | rate_kind | yes |  |
| rate_amount | numeric | yes |  |
| planned_cost | numeric |  | `0` |
| actual_cost | numeric |  | `0` |
| notes | text | yes |  |
| confirmed_at | timestamp with time zone | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### staff_availability

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| staff_type | staff_type |  |  |
| staff_id | uuid |  |  |
| kind | availability_kind |  | `'UNAVAILABLE'::availability_kind` |
| period | tstzrange |  |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### staff_rates

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| staff_type | staff_type |  |  |
| staff_id | uuid |  |  |
| rate_kind | rate_kind |  | `'DAILY'::rate_kind` |
| amount | numeric |  |  |
| currency | text |  | `'TND'::text` |
| role_title | text | yes |  |
| valid_from | date |  | `CURRENT_DATE` |
| valid_to | date | yes |  |
| is_active | boolean |  | `true` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### staff_skills

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| staff_type | staff_type |  |  |
| staff_id | uuid |  |  |
| skill_code | text |  |  |
| level | integer |  | `3` |
| certified | boolean |  | `false` |
| notes | text | yes |  |

### staff_timesheets

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| staff_type | staff_type |  |  |
| staff_id | uuid |  |  |
| assignment_id | uuid | yes |  |
| event_project_id | uuid | yes |  |
| rental_order_id | uuid | yes |  |
| work_date | date |  |  |
| hours | numeric |  |  |
| rate_amount | numeric |  | `0` |
| cost | numeric |  | `0` |
| status | timesheet_status |  | `'DRAFT'::timesheet_status` |
| description | text | yes |  |
| submitted_at | timestamp with time zone | yes |  |
| approved_at | timestamp with time zone | yes |  |
| approved_by | uuid | yes |  |
| rejection_reason | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### supplier_bills

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| bill_number | text |  |  |
| supplier_id | uuid |  |  |
| purchase_order_id | uuid | yes |  |
| event_project_id | uuid | yes |  |
| rental_order_id | uuid | yes |  |
| status | supplier_bill_status |  | `'RECEIVED'::supplier_bill_status` |
| currency | text |  | `'TND'::text` |
| bill_date | date |  | `CURRENT_DATE` |
| due_date | date | yes |  |
| net_total | numeric |  | `0` |
| tax_total | numeric |  | `0` |
| total | numeric |  | `0` |
| paid_total | numeric |  | `0` |
| category | text | yes |  |
| description | text | yes |  |
| storage_path | text | yes |  |
| approved_by | uuid | yes |  |
| approved_at | timestamp with time zone | yes |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### supplier_contacts

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| supplier_id | uuid |  |  |
| first_name | text |  |  |
| last_name | text |  | `''::text` |
| job_title | text | yes |  |
| email | citext | yes |  |
| phone | text | yes |  |
| is_primary | boolean |  | `false` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### supplier_payments

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| bill_id | uuid |  |  |
| payment_id | uuid | yes |  |
| amount | numeric |  |  |
| currency | text |  | `'TND'::text` |
| method | payment_method |  | `'BANK_TRANSFER'::payment_method` |
| paid_at | timestamp with time zone |  | `now()` |
| reference | text | yes |  |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### supplier_rate_cards

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| supplier_id | uuid |  |  |
| service_id | uuid | yes |  |
| name | text |  |  |
| unit | text |  | `'unit'::text` |
| unit_cost | numeric |  |  |
| currency | text |  | `'TND'::text` |
| min_quantity | numeric | yes |  |
| valid_from | date |  | `CURRENT_DATE` |
| valid_to | date | yes |  |
| is_active | boolean |  | `true` |
| notes | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### supplier_services

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| supplier_id | uuid |  |  |
| category | proposal_item_category |  | `'SUPPLIER'::proposal_item_category` |
| name | text |  |  |
| description | text | yes |  |
| is_active | boolean |  | `true` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### suppliers

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| supplier_number | text |  |  |
| name | text |  |  |
| legal_name | text | yes |  |
| tax_id | text | yes |  |
| category | text | yes |  |
| email | citext | yes |  |
| phone | text | yes |  |
| website | text | yes |  |
| address | jsonb | yes |  |
| payment_terms_days | integer |  | `30` |
| currency | text |  | `'TND'::text` |
| rating | numeric | yes |  |
| is_preferred | boolean |  | `false` |
| is_active | boolean |  | `true` |
| notes | text | yes |  |
| tags | text[] |  | `'{}'::text[]` |
| metadata | jsonb |  | `'{}'::jsonb` |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### tax_rates

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| code | text |  |  |
| name | text |  |  |
| rate_percent | numeric |  |  |
| country | text |  | `'TN'::text` |
| is_default | boolean |  | `false` |
| is_active | boolean |  | `true` |
| valid_from | date |  | `CURRENT_DATE` |
| valid_to | date | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### user_activity_logs

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | bigint |  |  |
| user_id | uuid | yes |  |
| action | text |  |  |
| entity_type | text | yes |  |
| entity_id | text | yes |  |
| metadata | jsonb |  | `'{}'::jsonb` |
| ip_address | text | yes |  |
| user_agent | text | yes |  |
| request_id | text | yes |  |
| created_at | timestamp with time zone |  | `now()` |

### user_roles

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| user_id | uuid |  |  |
| role_id | uuid |  |  |
| granted_by | uuid | yes |  |
| granted_at | timestamp with time zone |  | `now()` |

### vehicles

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| code | text |  |  |
| name | text |  |  |
| plate_number | text |  |  |
| vehicle_type | text |  | `'VAN'::text` |
| capacity_kg | numeric | yes |  |
| capacity_m3 | numeric | yes |  |
| status | vehicle_status |  | `'AVAILABLE'::vehicle_status` |
| insurance_until | date | yes |  |
| inspection_until | date | yes |  |
| odometer_km | integer | yes |  |
| is_active | boolean |  | `true` |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### warehouse_locations

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| warehouse_id | uuid |  |  |
| parent_id | uuid | yes |  |
| code | text |  |  |
| name | text | yes |  |
| kind | text |  | `'ZONE'::text` |
| is_active | boolean |  | `true` |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

### warehouses

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | uuid |  | `gen_random_uuid()` |
| code | text |  |  |
| name | text |  |  |
| address_line1 | text | yes |  |
| address_line2 | text | yes |  |
| city | text | yes |  |
| region | text | yes |  |
| postal_code | text | yes |  |
| country | text |  | `'TN'::text` |
| phone | text | yes |  |
| latitude | numeric | yes |  |
| longitude | numeric | yes |  |
| is_default | boolean |  | `false` |
| is_active | boolean |  | `true` |
| notes | text | yes |  |
| created_by | uuid | yes |  |
| updated_by | uuid | yes |  |
| created_at | timestamp with time zone |  | `now()` |
| updated_at | timestamp with time zone |  | `now()` |

## Views

- `equipment_stock_summary`
- `quotation_items`
- `quotations`
- `staff_directory`

## Functions

Public functions are callable through PostgREST (`supabase.rpc`) by authenticated users holding the permissions asserted inside; `app.*` functions are internal.

- `app.apply_inventory_movement()` → trigger
- `app.apply_payment_allocation()` → trigger
- `app.apply_rls(p_table regclass, p_read text, p_write text, p_delete text)` → void
- `app.apply_supplier_payment()` → trigger
- `app.assert_permission(VARIADIC p_codes text[])` → void
- `app.assert_staff_exists()` → trigger
- `app.asset_receipt_on_insert()` → trigger
- `app.assign_customer_number()` → trigger
- `app.assign_lead_number()` → trigger
- `app.attach_audit(p_table regclass)` → void
- `app.attach_standard_triggers(p_table regclass)` → void
- `app.audit_row_change()` → trigger
- `app.base_rental_price(p_pricing equipment_pricing, p_period tstzrange)` → numeric
- `app.budget_item_estimate()` → trigger
- `app.check_delivery_transition()` → trigger
- `app.check_event_project_transition()` → trigger
- `app.check_expense_transition()` → trigger
- `app.check_lead_transition()` → trigger
- `app.check_po_transition()` → trigger
- `app.check_quotation_transition()` → trigger
- `app.check_rental_order_transition()` → trigger
- `app.compute_credit_line()` → trigger
- `app.compute_invoice_line()` → trigger
- `app.compute_line(p_qty numeric, p_unit_price numeric, p_disc_pct numeric, p_disc_amt numeric, p_tax_pct numeric, p_scale integer)` → app.line_totals
- `app.compute_po_line()` → trigger
- `app.compute_proposal_item()` → trigger
- `app.compute_rental_line()` → trigger
- `app.cost_from_delivery()` → trigger
- `app.cost_from_equipment_requirement()` → trigger
- `app.cost_from_expense()` → trigger
- `app.cost_from_supplier_bill()` → trigger
- `app.cost_from_timesheet()` → trigger
- `app.currency_scale(p_currency text)` → integer
- `app.current_actor()` → uuid
- `app.current_pricing(p_equipment_id uuid, p_on date, p_currency text)` → equipment_pricing
- `app.customer_snapshot(p_customer_id uuid)` → jsonb
- `app.default_tax_rate()` → tax_rates
- `app.expense_status_timestamps()` → trigger
- `app.forbid_change()` → trigger
- `app.grant_role_permissions(p_role text, VARIADIC p_codes text[])` → void
- `app.guard_credit_items()` → trigger
- `app.guard_invoice_header()` → trigger
- `app.guard_invoice_items()` → trigger
- `app.guard_order_items()` → trigger
- `app.guard_po_items()` → trigger
- `app.guard_profile_self_update()` → trigger
- `app.guard_proposal_version_items()` → trigger
- `app.guard_quotation_items()` → trigger
- `app.guard_supplier_bill()` → trigger
- `app.handle_auth_user_email_change()` → trigger
- `app.handle_new_auth_user()` → trigger
- `app.has_any_permission(VARIADIC p_codes text[])` → boolean
- `app.has_permission(p_code text)` → boolean
- `app.internal_equipment_cost(p_equipment_id uuid, p_days numeric, p_quantity numeric)` → numeric
- `app.is_active_user()` → boolean
- `app.margin_percent(p_price numeric, p_cost numeric)` → numeric
- `app.next_document_number(p_kind text, p_prefix text, p_year integer)` → text
- `app.not_found(p_entity text, p_id uuid)` → void
- `app.notify_event_brief()` → trigger
- `app.notify_event_proposal()` → trigger
- `app.notify_order_confirmed()` → trigger
- `app.notify_payment()` → trigger
- `app.notify_permission(p_type notification_type, p_permission text, p_title text, p_body text, p_entity_type text, p_entity_id uuid, p_url text, p_dedupe_key text)` → integer
- `app.notify_rental_quotation()` → trigger
- `app.notify_rental_request()` → trigger
- `app.notify_users(p_type notification_type, p_recipients uuid[], p_title text, p_body text, p_entity_type text, p_entity_id uuid, p_url text, p_dedupe_key text)` → integer
- `app.number_delivery()` → trigger
- `app.number_employee()` → trigger
- `app.number_event_brief()` → trigger
- `app.number_event_project()` → trigger
- `app.number_event_proposal()` → trigger
- `app.number_expense()` → trigger
- `app.number_freelancer()` → trigger
- `app.number_inventory_transfer()` → trigger
- `app.number_payment()` → trigger
- `app.number_purchase_order()` → trigger
- `app.number_rental_order()` → trigger
- `app.number_rental_quotation()` → trigger
- `app.number_rental_request()` → trigger
- `app.number_supplier()` → trigger
- `app.payment_ledger()` → trigger
- `app.peak_committed(p_equipment_id uuid, p_warehouse_id uuid, p_period tstzrange, p_exclude_source_id uuid)` → integer
- `app.prepare_assignment()` → trigger
- `app.prepare_timesheet()` → trigger
- `app.price_rule_adjustment(p_equipment_id uuid, p_quantity integer, p_days integer, p_customer_type customer_type, p_on date)` → numeric
- `app.raise_error(p_code text, p_message text, p_hint text)` → void
- `app.rate_limit_hit(p_bucket text, p_limit integer, p_window_seconds integer)` → integer
- `app.recompute_budget_totals()` → trigger
- `app.recompute_credit_totals()` → trigger
- `app.recompute_invoice_totals()` → trigger
- `app.recompute_po_totals()` → trigger
- `app.recompute_proposal_version_totals()` → trigger
- `app.recompute_rental_order_totals()` → trigger
- `app.recompute_rental_quotation_totals()` → trigger
- `app.rental_days(p_period tstzrange)` → integer
- `app.rollup_actual_costs()` → trigger
- `app.rollup_timesheet_cost()` → trigger
- `app.set_actor_columns()` → trigger
- `app.set_updated_at()` → trigger
- `app.slugify(p_text text)` → text
- `app.staff_rate(p_staff_type staff_type, p_staff_id uuid, p_kind rate_kind, p_on date)` → numeric
- `app.task_status_timestamps()` → trigger
- `app.upsert_cost_allocation(p_source cost_source, p_source_id uuid, p_project uuid, p_order uuid, p_amount numeric, p_category text, p_description text, p_budget_item uuid, p_at timestamp with time zone)` → void
- `app.user_permissions(p_user uuid)` → SETOF text
- `app.users_with_permission(p_code text)` → uuid[]
- `public.activity_feed(p_limit integer, p_before timestamp with time zone)` → TABLE(occurred_at timestamp with time zone, actor_id uuid, actor_name text, source text, action text, entity_type text, entity_id text, summary text)
- `public.allocate_payment(p_payment_id uuid, p_invoice_id uuid, p_amount numeric)` → payment_allocations
- `public.approve_event_budget(p_budget_id uuid)` → event_budgets
- `public.approve_event_proposal(p_proposal_id uuid, p_accepted_by_name text, p_method acceptance_method, p_notes text, p_project_manager_id uuid)` → event_projects
- `public.approve_timesheets(p_ids uuid[])` → integer
- `public.assign_asset_to_reservation(p_reservation_id uuid, p_asset_id uuid)` → inventory_reservations
- `public.assign_event_brief(p_brief_id uuid, p_user_id uuid)` → event_briefs
- `public.assign_staff(p_staff_type staff_type, p_staff_id uuid, p_period tstzrange, p_role_title text, p_event_project_id uuid, p_rental_order_id uuid, p_staff_requirement_id uuid, p_rate_kind rate_kind, p_rate_amount numeric, p_status assignment_status, p_notes text)` → staff_assignments
- `public.availability_calendar(p_equipment_id uuid, p_warehouse_id uuid, p_from date, p_to date)` → TABLE(day date, quantity_total integer, committed integer, available integer)
- `public.cancel_invoice(p_invoice_id uuid, p_reason text)` → invoices
- `public.cancel_maintenance(p_id uuid)` → equipment_maintenance_records
- `public.cancel_payment(p_payment_id uuid, p_reason text)` → payments
- `public.cash_flow(p_from date, p_to date, p_granularity text)` → TABLE(period date, inflows numeric, outflows numeric, net numeric)
- `public.check_availability(p_equipment_id uuid, p_warehouse_id uuid, p_period tstzrange, p_exclude_source_id uuid)` → TABLE(equipment_id uuid, warehouse_id uuid, quantity_total integer, quantity_on_hand integer, peak_committed integer, available integer)
- `public.check_availability_many(p_items jsonb, p_exclude_source_id uuid)` → TABLE(equipment_id uuid, warehouse_id uuid, requested integer, quantity_total integer, peak_committed integer, available integer, is_available boolean)
- `public.checkout_reservation(p_reservation_id uuid, p_quantity integer, p_asset_id uuid, p_checkout_id uuid)` → inventory_allocations
- `public.close_return(p_return_id uuid, p_notes text)` → equipment_returns
- `public.complete_checkout(p_checkout_id uuid, p_received_by_name text, p_notes text)` → equipment_checkouts
- `public.complete_maintenance(p_id uuid, p_outcome text, p_cost numeric, p_condition asset_condition)` → equipment_maintenance_records
- `public.confirm_rental_order(p_order_id uuid)` → rental_orders
- `public.confirm_reservations(p_source_type reservation_source, p_source_id uuid)` → integer
- `public.create_credit_note(p_invoice_id uuid, p_reason text, p_items jsonb)` → credit_notes
- `public.create_event_proposal(p_project_id uuid, p_title text)` → event_proposals
- `public.create_invoice_from_event_project(p_project_id uuid, p_kind invoice_kind, p_percent numeric)` → invoices
- `public.create_invoice_from_rental_order(p_order_id uuid, p_kind invoice_kind)` → invoices
- `public.create_order_from_quotation(p_quotation_id uuid)` → rental_orders
- `public.create_project_from_brief(p_brief_id uuid, p_customer_id uuid, p_project_manager_id uuid, p_sales_owner_id uuid)` → event_projects
- `public.create_purchase_order_from_requirement(p_requirement_id uuid, p_supplier_id uuid)` → purchase_orders
- `public.create_quotation_from_request(p_request_id uuid)` → rental_quotations
- `public.dashboard_kpis(p_from date, p_to date, p_division business_division)` → jsonb
- `public.decline_event_brief(p_brief_id uuid, p_reason text)` → event_briefs
- `public.equipment_utilization(p_from date, p_to date, p_warehouse_id uuid)` → TABLE(equipment_id uuid, sku text, name text, category_id uuid, quantity_total integer, owned_unit_days numeric, committed_unit_days numeric, utilization_percent numeric)
- `public.expire_held_reservations()` → integer
- `public.finalize_rental_return(p_return_id uuid)` → rental_returns
- `public.identify_request_customer(p_request_id uuid, p_customer_id uuid)` → rental_requests
- `public.issue_credit_note(p_credit_note_id uuid)` → credit_notes
- `public.issue_invoice(p_invoice_id uuid)` → invoices
- `public.my_profile()` → jsonb
- `public.new_proposal_version(p_proposal_id uuid)` → event_proposal_versions
- `public.open_checkout(p_source_type reservation_source, p_source_id uuid, p_warehouse_id uuid, p_scheduled_at timestamp with time zone, p_notes text)` → equipment_checkouts
- `public.open_rental_return(p_order_id uuid, p_returned_by_name text, p_notes text)` → rental_returns
- `public.open_return(p_source_type reservation_source, p_source_id uuid, p_warehouse_id uuid, p_returned_by_name text, p_notes text)` → equipment_returns
- `public.payables_aging()` → TABLE(bucket text, bill_count bigint, amount numeric)
- `public.plan_delivery(p_kind delivery_kind, p_window tstzrange, p_rental_order_id uuid, p_event_project_id uuid, p_vehicle_id uuid, p_driver_id uuid, p_address jsonb, p_contact_name text, p_contact_phone text, p_notes text)` → deliveries
- `public.price_rental_line(p_equipment_id uuid, p_period tstzrange, p_quantity integer, p_customer_type customer_type, p_currency text)` → TABLE(equipment_id uuid, days integer, unit_period_price numeric, base_period_price numeric, adjustment_percent numeric, deposit_per_unit numeric, currency text)
- `public.project_profitability(p_project_id uuid)` → jsonb
- `public.project_profitability_list(p_from date, p_to date, p_status event_project_status, p_customer_id uuid)` → SETOF jsonb
- `public.rate_limit_hit(p_bucket text, p_limit integer, p_window_seconds integer)` → integer
- `public.receivables_aging()` → TABLE(bucket text, invoice_count bigint, amount numeric)
- `public.receive_purchase_order(p_id uuid, p_lines jsonb)` → purchase_orders
- `public.receive_transfer(p_transfer_id uuid)` → inventory_transfers
- `public.record_inventory_movement(p_equipment_id uuid, p_warehouse_id uuid, p_movement_type movement_type, p_quantity integer, p_asset_id uuid, p_reference_type text, p_reference_id uuid, p_unit_cost numeric, p_reason text, p_occurred_at timestamp with time zone)` → inventory_movements
- `public.record_payment(p_payload jsonb)` → payments
- `public.record_quotation_acceptance(p_quotation_id uuid, p_accepted_by_name text, p_method acceptance_method, p_notes text)` → rental_quotations
- `public.register_document(p_kind document_kind, p_title text, p_entity_type text, p_entity_id uuid, p_storage_path text, p_size bigint, p_checksum text, p_number text, p_customer_id uuid, p_mime text, p_metadata jsonb)` → documents
- `public.reject_event_proposal(p_proposal_id uuid, p_reason text)` → event_proposals
- `public.reject_quotation(p_quotation_id uuid, p_reason text)` → rental_quotations
- `public.release_reservation(p_reservation_id uuid, p_reason text)` → inventory_reservations
- `public.release_reservations(p_source_type reservation_source, p_source_id uuid, p_reason text)` → integer
- `public.rental_assignable_users()` → TABLE(id uuid, full_name text, email text)
- `public.rental_order_profitability(p_order_id uuid)` → jsonb
- `public.rental_order_profitability_list(p_from date, p_to date, p_status rental_order_status, p_customer_id uuid)` → SETOF jsonb
- `public.rental_pick_list(p_order_id uuid)` → jsonb
- `public.reprice_quotation(p_quotation_id uuid)` → rental_quotations
- `public.reserve_inventory(p_equipment_id uuid, p_warehouse_id uuid, p_period tstzrange, p_quantity integer, p_source_type reservation_source, p_source_id uuid, p_source_line_id uuid, p_status reservation_status, p_hold_minutes integer, p_asset_id uuid, p_notes text)` → SETOF inventory_reservations
- `public.reserve_project_equipment(p_project_id uuid, p_requirement_ids uuid[])` → integer
- `public.return_allocation(p_allocation_id uuid, p_return_id uuid, p_quantity_ok integer, p_quantity_damaged integer, p_quantity_missing integer, p_condition asset_condition, p_damage_description text, p_repair_cost_estimate numeric, p_charge_to_customer boolean, p_charge_amount numeric, p_photos jsonb)` → equipment_inspections
- `public.revise_event_budget(p_project_id uuid)` → event_budgets
- `public.revise_quotation(p_quotation_id uuid)` → rental_quotations
- `public.run_scheduled_notifications()` → jsonb
- `public.schedule_maintenance(p_equipment_id uuid, p_warehouse_id uuid, p_period tstzrange, p_kind maintenance_kind, p_asset_id uuid, p_quantity integer, p_description text, p_supplier_id uuid)` → equipment_maintenance_records
- `public.search_customers(p_query text, p_limit integer)` → TABLE(id uuid, customer_number text, display_name text, type customer_type, email extensions.citext, phone text)
- `public.send_event_proposal(p_proposal_id uuid, p_to_email text)` → event_proposals
- `public.send_rental_quotation(p_quotation_id uuid, p_to_email text)` → rental_quotations
- `public.settle_rental_deposit(p_deposit_id uuid, p_retain_amount numeric, p_reason text, p_refund_method payment_method, p_account_id uuid)` → rental_deposits
- `public.ship_transfer(p_transfer_id uuid)` → inventory_transfers
- `public.start_maintenance(p_id uuid)` → equipment_maintenance_records
- `public.submit_event_brief(p_payload jsonb)` → event_briefs
- `public.submit_rental_request(p_payload jsonb)` → rental_requests
- `public.transition_delivery(p_id uuid, p_status delivery_status)` → deliveries
- `public.transition_event_project(p_project_id uuid, p_status event_project_status, p_reason text)` → event_projects
- `public.transition_expense(p_id uuid, p_status expense_status, p_reason text, p_account_id uuid)` → expenses
- `public.transition_purchase_order(p_id uuid, p_status purchase_order_status)` → purchase_orders
- `public.transition_rental_order(p_order_id uuid, p_status rental_order_status, p_reason text)` → rental_orders
- `public.transition_supplier_bill(p_bill_id uuid, p_status supplier_bill_status, p_reason text)` → supplier_bills
- `public.unaccent_lite(p text)` → text
- `public.vat_summary(p_from date, p_to date)` → TABLE(period date, collected numeric, credited numeric, deductible_bills numeric, deductible_expenses numeric, net_payable numeric)
