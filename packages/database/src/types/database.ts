
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "actor_id": string | null,"actor_role": string | null,"changed_columns": (string)[] | null,"id": number,"new_data": Json | null,"occurred_at": string,"old_data": Json | null,"operation": string,"request_id": string | null,"row_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"actor_role"?: string | null,"changed_columns"?: (string)[] | null,"id"?: never,"new_data"?: Json | null,"occurred_at"?: string,"old_data"?: Json | null,"operation": string,"request_id"?: string | null,"row_id": string,"table_name": string
                  }
                  Update: {
                    "actor_id"?: string | null,"actor_role"?: string | null,"changed_columns"?: (string)[] | null,"id"?: never,"new_data"?: Json | null,"occurred_at"?: string,"old_data"?: Json | null,"operation"?: string,"request_id"?: string | null,"row_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"credit_note_items": {
                  Row: {
                    "created_at": string,"credit_note_id": string,"description": string,"discount": number,"discount_amount": number,"discount_percent": number,"gross": number,"id": string,"net": number,"quantity": number,"sort_order": number,"tax": number,"tax_rate_id": string | null,"tax_rate_percent": number,"total": number,"unit_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credit_note_id": string,"description": string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"gross"?: number,"id"?: string,"net"?: number,"quantity"?: number,"sort_order"?: number,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit_price"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"credit_note_id"?: string,"description"?: string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"gross"?: number,"id"?: string,"net"?: number,"quantity"?: number,"sort_order"?: number,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_note_items_credit_note_id_fkey"
      columns: ["credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_notes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_note_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_notes": {
                  Row: {
                    "created_at": string,"created_by": string | null,"credit_note_number": string | null,"currency": string,"customer_id": string,"discount_total": number,"document_id": string | null,"id": string,"invoice_id": string,"issue_date": string | null,"issued_at": string | null,"issued_by": string | null,"net_total": number,"reason": string,"status": Database["public"]['Enums']["credit_note_status"],"subtotal": number,"tax_total": number,"total": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"credit_note_number"?: string | null,"currency"?: string,"customer_id": string,"discount_total"?: number,"document_id"?: string | null,"id"?: string,"invoice_id": string,"issue_date"?: string | null,"issued_at"?: string | null,"issued_by"?: string | null,"net_total"?: number,"reason": string,"status"?: Database["public"]['Enums']["credit_note_status"],"subtotal"?: number,"tax_total"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"credit_note_number"?: string | null,"currency"?: string,"customer_id"?: string,"discount_total"?: number,"document_id"?: string | null,"id"?: string,"invoice_id"?: string,"issue_date"?: string | null,"issued_at"?: string | null,"issued_by"?: string | null,"net_total"?: number,"reason"?: string,"status"?: Database["public"]['Enums']["credit_note_status"],"subtotal"?: number,"tax_total"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_notes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_document_fk"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_addresses": {
                  Row: {
                    "city": string,"country": string,"created_at": string,"customer_id": string,"id": string,"is_billing": boolean,"is_default": boolean,"label": string | null,"latitude": number | null,"line1": string,"line2": string | null,"longitude": number | null,"postal_code": string | null,"region": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"country"?: string,"created_at"?: string,"customer_id": string,"id"?: string,"is_billing"?: boolean,"is_default"?: boolean,"label"?: string | null,"latitude"?: number | null,"line1": string,"line2"?: string | null,"longitude"?: number | null,"postal_code"?: string | null,"region"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "city"?: string,"country"?: string,"created_at"?: string,"customer_id"?: string,"id"?: string,"is_billing"?: boolean,"is_default"?: boolean,"label"?: string | null,"latitude"?: number | null,"line1"?: string,"line2"?: string | null,"longitude"?: number | null,"postal_code"?: string | null,"region"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_addresses_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_contacts": {
                  Row: {
                    "created_at": string,"created_by": string | null,"customer_id": string,"email": string | null,"first_name": string,"id": string,"is_primary": boolean,"job_title": string | null,"last_name": string,"mobile": string | null,"notes": string | null,"phone": string | null,"receives_invoices": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"customer_id": string,"email"?: string | null,"first_name": string,"id"?: string,"is_primary"?: boolean,"job_title"?: string | null,"last_name"?: string,"mobile"?: string | null,"notes"?: string | null,"phone"?: string | null,"receives_invoices"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"email"?: string | null,"first_name"?: string,"id"?: string,"is_primary"?: boolean,"job_title"?: string | null,"last_name"?: string,"mobile"?: string | null,"notes"?: string | null,"phone"?: string | null,"receives_invoices"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_contacts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_contacts_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_contacts_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_documents": {
                  Row: {
                    "created_at": string,"customer_id": string,"id": string,"kind": string,"mime_type": string | null,"size_bytes": number | null,"storage_bucket": string,"storage_path": string,"title": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"id"?: string,"kind"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_bucket"?: string,"storage_path": string,"title": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"id"?: string,"kind"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_bucket"?: string,"storage_path"?: string,"title"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_documents_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_notes": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"customer_id": string,"id": string,"is_pinned": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"customer_id": string,"id"?: string,"is_pinned"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"id"?: string,"is_pinned"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_notes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_notes_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_notes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "created_at": string,"created_by": string | null,"credit_limit": number | null,"customer_number": string,"display_name": string,"email": string | null,"id": string,"industry": string | null,"is_active": boolean,"legal_name": string | null,"metadata": NonNullable<Json>,"notes": string | null,"owner_id": string | null,"payment_terms_days": number,"phone": string | null,"preferred_language": string,"registration_number": string | null,"source": Database["public"]['Enums']["lead_source"] | null,"tags": (string)[],"tax_id": string | null,"type": Database["public"]['Enums']["customer_type"],"updated_at": string,"updated_by": string | null,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"credit_limit"?: number | null,"customer_number": string,"display_name": string,"email"?: string | null,"id"?: string,"industry"?: string | null,"is_active"?: boolean,"legal_name"?: string | null,"metadata"?: NonNullable<Json>,"notes"?: string | null,"owner_id"?: string | null,"payment_terms_days"?: number,"phone"?: string | null,"preferred_language"?: string,"registration_number"?: string | null,"source"?: Database["public"]['Enums']["lead_source"] | null,"tags"?: (string)[],"tax_id"?: string | null,"type"?: Database["public"]['Enums']["customer_type"],"updated_at"?: string,"updated_by"?: string | null,"website"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"credit_limit"?: number | null,"customer_number"?: string,"display_name"?: string,"email"?: string | null,"id"?: string,"industry"?: string | null,"is_active"?: boolean,"legal_name"?: string | null,"metadata"?: NonNullable<Json>,"notes"?: string | null,"owner_id"?: string | null,"payment_terms_days"?: number,"phone"?: string | null,"preferred_language"?: string,"registration_number"?: string | null,"source"?: Database["public"]['Enums']["lead_source"] | null,"tags"?: (string)[],"tax_id"?: string | null,"type"?: Database["public"]['Enums']["customer_type"],"updated_at"?: string,"updated_by"?: string | null,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customers_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customers_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"deliveries": {
                  Row: {
                    "address": Json | null,"arrived_at": string | null,"checkout_id": string | null,"completed_at": string | null,"contact_name": string | null,"contact_phone": string | null,"cost": number,"created_at": string,"created_by": string | null,"delivery_number": string,"departed_at": string | null,"distance_km": number | null,"driver_id": string | null,"event_project_id": string | null,"id": string,"kind": Database["public"]['Enums']["delivery_kind"],"notes": string | null,"proof_photos": NonNullable<Json>,"rental_order_id": string | null,"return_id": string | null,"scheduled_window": unknown,"signature_path": string | null,"status": Database["public"]['Enums']["delivery_status"],"transfer_id": string | null,"updated_at": string,"updated_by": string | null,"vehicle_id": string | null,"warehouse_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: Json | null,"arrived_at"?: string | null,"checkout_id"?: string | null,"completed_at"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"cost"?: number,"created_at"?: string,"created_by"?: string | null,"delivery_number": string,"departed_at"?: string | null,"distance_km"?: number | null,"driver_id"?: string | null,"event_project_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["delivery_kind"],"notes"?: string | null,"proof_photos"?: NonNullable<Json>,"rental_order_id"?: string | null,"return_id"?: string | null,"scheduled_window": unknown,"signature_path"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"],"transfer_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"vehicle_id"?: string | null,"warehouse_id"?: string | null
                  }
                  Update: {
                    "address"?: Json | null,"arrived_at"?: string | null,"checkout_id"?: string | null,"completed_at"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"cost"?: number,"created_at"?: string,"created_by"?: string | null,"delivery_number"?: string,"departed_at"?: string | null,"distance_km"?: number | null,"driver_id"?: string | null,"event_project_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["delivery_kind"],"notes"?: string | null,"proof_photos"?: NonNullable<Json>,"rental_order_id"?: string | null,"return_id"?: string | null,"scheduled_window"?: unknown,"signature_path"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"],"transfer_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"vehicle_id"?: string | null,"warehouse_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "deliveries_checkout_id_fkey"
      columns: ["checkout_id"]
isOneToOne: false
      referencedRelation: "equipment_checkouts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_driver_id_fkey"
      columns: ["driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_return_id_fkey"
      columns: ["return_id"]
isOneToOne: false
      referencedRelation: "equipment_returns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_transfer_id_fkey"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "inventory_transfers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_checklists": {
                  Row: {
                    "created_at": string,"delivery_id": string,"done_at": string | null,"done_by": string | null,"id": string,"is_done": boolean,"label": string,"sort_order": number,"stage": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delivery_id": string,"done_at"?: string | null,"done_by"?: string | null,"id"?: string,"is_done"?: boolean,"label": string,"sort_order"?: number,"stage"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"delivery_id"?: string,"done_at"?: string | null,"done_by"?: string | null,"id"?: string,"is_done"?: boolean,"label"?: string,"sort_order"?: number,"stage"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_checklists_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_checklists_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_incidents": {
                  Row: {
                    "created_at": string,"delivery_id": string,"description": string | null,"id": string,"occurred_at": string,"reported_by": string | null,"resolution": string | null,"resolved_at": string | null,"severity": Database["public"]['Enums']["incident_severity"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delivery_id": string,"description"?: string | null,"id"?: string,"occurred_at"?: string,"reported_by"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"severity"?: Database["public"]['Enums']["incident_severity"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"delivery_id"?: string,"description"?: string | null,"id"?: string,"occurred_at"?: string,"reported_by"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"severity"?: Database["public"]['Enums']["incident_severity"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_incidents_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_incidents_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_items": {
                  Row: {
                    "asset_id": string | null,"created_at": string,"delivered": boolean,"delivery_id": string,"equipment_id": string,"id": string,"loaded": boolean,"notes": string | null,"quantity": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id"?: string | null,"created_at"?: string,"delivered"?: boolean,"delivery_id": string,"equipment_id": string,"id"?: string,"loaded"?: boolean,"notes"?: string | null,"quantity": number,"updated_at"?: string
                  }
                  Update: {
                    "asset_id"?: string | null,"created_at"?: string,"delivered"?: boolean,"delivery_id"?: string,"equipment_id"?: string,"id"?: string,"loaded"?: boolean,"notes"?: string | null,"quantity"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_items_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "inventory_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_items_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    }
                  ]
                },"delivery_routes": {
                  Row: {
                    "address": Json | null,"arrived_at": string | null,"created_at": string,"delivery_id": string,"departed_at": string | null,"id": string,"notes": string | null,"planned_at": string | null,"sequence": number,"stop_label": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: Json | null,"arrived_at"?: string | null,"created_at"?: string,"delivery_id": string,"departed_at"?: string | null,"id"?: string,"notes"?: string | null,"planned_at"?: string | null,"sequence"?: number,"stop_label": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: Json | null,"arrived_at"?: string | null,"created_at"?: string,"delivery_id"?: string,"departed_at"?: string | null,"id"?: string,"notes"?: string | null,"planned_at"?: string | null,"sequence"?: number,"stop_label"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_routes_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    }
                  ]
                },"deposit_transactions": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"id": string,"invoice_id": string | null,"notes": string | null,"occurred_at": string,"payment_id": string | null,"rental_deposit_id": string,"type": Database["public"]['Enums']["deposit_transaction_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invoice_id"?: string | null,"notes"?: string | null,"occurred_at"?: string,"payment_id"?: string | null,"rental_deposit_id": string,"type": Database["public"]['Enums']["deposit_transaction_type"]
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invoice_id"?: string | null,"notes"?: string | null,"occurred_at"?: string,"payment_id"?: string | null,"rental_deposit_id"?: string,"type"?: Database["public"]['Enums']["deposit_transaction_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "deposit_transactions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deposit_transactions_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deposit_transactions_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deposit_transactions_rental_deposit_id_fkey"
      columns: ["rental_deposit_id"]
isOneToOne: false
      referencedRelation: "rental_deposits"
      referencedColumns: ["id"]
    }
                  ]
                },"document_templates": {
                  Row: {
                    "code": string,"config": NonNullable<Json>,"created_at": string,"description": string | null,"engine": string,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["document_kind"],"name": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"config"?: NonNullable<Json>,"created_at"?: string,"description"?: string | null,"engine"?: string,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["document_kind"],"name": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "code"?: string,"config"?: NonNullable<Json>,"created_at"?: string,"description"?: string | null,"engine"?: string,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["document_kind"],"name"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"document_versions": {
                  Row: {
                    "checksum": string | null,"created_at": string,"document_id": string,"generated_by": string | null,"id": string,"notes": string | null,"size_bytes": number | null,"storage_path": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "checksum"?: string | null,"created_at"?: string,"document_id": string,"generated_by"?: string | null,"id"?: string,"notes"?: string | null,"size_bytes"?: number | null,"storage_path": string,"version": number
                  }
                  Update: {
                    "checksum"?: string | null,"created_at"?: string,"document_id"?: string,"generated_by"?: string | null,"id"?: string,"notes"?: string | null,"size_bytes"?: number | null,"storage_path"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_versions_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_versions_generated_by_fkey"
      columns: ["generated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "checksum": string | null,"created_at": string,"current_version": number,"customer_id": string | null,"entity_id": string | null,"entity_type": string | null,"generated_by": string | null,"id": string,"is_confidential": boolean,"kind": Database["public"]['Enums']["document_kind"],"metadata": NonNullable<Json>,"mime_type": string,"number": string | null,"size_bytes": number | null,"storage_bucket": string,"storage_path": string,"template_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checksum"?: string | null,"created_at"?: string,"current_version"?: number,"customer_id"?: string | null,"entity_id"?: string | null,"entity_type"?: string | null,"generated_by"?: string | null,"id"?: string,"is_confidential"?: boolean,"kind"?: Database["public"]['Enums']["document_kind"],"metadata"?: NonNullable<Json>,"mime_type"?: string,"number"?: string | null,"size_bytes"?: number | null,"storage_bucket"?: string,"storage_path": string,"template_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "checksum"?: string | null,"created_at"?: string,"current_version"?: number,"customer_id"?: string | null,"entity_id"?: string | null,"entity_type"?: string | null,"generated_by"?: string | null,"id"?: string,"is_confidential"?: boolean,"kind"?: Database["public"]['Enums']["document_kind"],"metadata"?: NonNullable<Json>,"mime_type"?: string,"number"?: string | null,"size_bytes"?: number | null,"storage_bucket"?: string,"storage_path"?: string,"template_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_generated_by_fkey"
      columns: ["generated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "document_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"drivers": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"license_categories": (string)[],"license_number": string | null,"license_until": string | null,"notes": string | null,"phone": string | null,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"license_categories"?: (string)[],"license_number"?: string | null,"license_until"?: string | null,"notes"?: string | null,"phone"?: string | null,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"license_categories"?: (string)[],"license_number"?: string | null,"license_until"?: string | null,"notes"?: string | null,"phone"?: string | null,"staff_id"?: string,"staff_type"?: Database["public"]['Enums']["staff_type"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_logs": {
                  Row: {
                    "attempts": number,"cc": (string)[] | null,"created_at": string,"entity_id": string | null,"entity_type": string | null,"error": string | null,"id": string,"notification_id": string | null,"payload": NonNullable<Json>,"provider": string | null,"provider_message_id": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["email_status"],"subject": string,"template": string | null,"to_email": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"cc"?: (string)[] | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"error"?: string | null,"id"?: string,"notification_id"?: string | null,"payload"?: NonNullable<Json>,"provider"?: string | null,"provider_message_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["email_status"],"subject": string,"template"?: string | null,"to_email": string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"cc"?: (string)[] | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"error"?: string | null,"id"?: string,"notification_id"?: string | null,"payload"?: NonNullable<Json>,"provider"?: string | null,"provider_message_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["email_status"],"subject"?: string,"template"?: string | null,"to_email"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_logs_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    }
                  ]
                },"employees": {
                  Row: {
                    "created_at": string,"created_by": string | null,"daily_cost": number | null,"department": string | null,"email": string | null,"emergency_contact": Json | null,"employee_number": string,"employment_type": string,"end_date": string | null,"first_name": string,"hire_date": string | null,"hourly_cost": number | null,"id": string,"is_active": boolean,"job_title": string | null,"last_name": string,"metadata": NonNullable<Json>,"notes": string | null,"phone": string | null,"profile_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"daily_cost"?: number | null,"department"?: string | null,"email"?: string | null,"emergency_contact"?: Json | null,"employee_number": string,"employment_type"?: string,"end_date"?: string | null,"first_name": string,"hire_date"?: string | null,"hourly_cost"?: number | null,"id"?: string,"is_active"?: boolean,"job_title"?: string | null,"last_name": string,"metadata"?: NonNullable<Json>,"notes"?: string | null,"phone"?: string | null,"profile_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"daily_cost"?: number | null,"department"?: string | null,"email"?: string | null,"emergency_contact"?: Json | null,"employee_number"?: string,"employment_type"?: string,"end_date"?: string | null,"first_name"?: string,"hire_date"?: string | null,"hourly_cost"?: number | null,"id"?: string,"is_active"?: boolean,"job_title"?: string | null,"last_name"?: string,"metadata"?: NonNullable<Json>,"notes"?: string | null,"phone"?: string | null,"profile_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employees_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment": {
                  Row: {
                    "brand": string | null,"category_id": string,"created_at": string,"created_by": string | null,"description": string | null,"dimensions_cm": Json | null,"id": string,"internal_daily_cost": number | null,"is_active": boolean,"is_featured": boolean,"is_rentable": boolean,"metadata": NonNullable<Json>,"min_rental_days": number,"model": string | null,"name": string,"power_watts": number | null,"replacement_value": number,"requires_operator": boolean,"setup_minutes": number,"short_description": string | null,"sku": string,"slug": string,"specifications": NonNullable<Json>,"tags": (string)[],"tracking_type": Database["public"]['Enums']["tracking_type"],"unit": string,"updated_at": string,"updated_by": string | null,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"category_id": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"dimensions_cm"?: Json | null,"id"?: string,"internal_daily_cost"?: number | null,"is_active"?: boolean,"is_featured"?: boolean,"is_rentable"?: boolean,"metadata"?: NonNullable<Json>,"min_rental_days"?: number,"model"?: string | null,"name": string,"power_watts"?: number | null,"replacement_value"?: number,"requires_operator"?: boolean,"setup_minutes"?: number,"short_description"?: string | null,"sku": string,"slug": string,"specifications"?: NonNullable<Json>,"tags"?: (string)[],"tracking_type"?: Database["public"]['Enums']["tracking_type"],"unit"?: string,"updated_at"?: string,"updated_by"?: string | null,"weight_kg"?: number | null
                  }
                  Update: {
                    "brand"?: string | null,"category_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"dimensions_cm"?: Json | null,"id"?: string,"internal_daily_cost"?: number | null,"is_active"?: boolean,"is_featured"?: boolean,"is_rentable"?: boolean,"metadata"?: NonNullable<Json>,"min_rental_days"?: number,"model"?: string | null,"name"?: string,"power_watts"?: number | null,"replacement_value"?: number,"requires_operator"?: boolean,"setup_minutes"?: number,"short_description"?: string | null,"sku"?: string,"slug"?: string,"specifications"?: NonNullable<Json>,"tags"?: (string)[],"tracking_type"?: Database["public"]['Enums']["tracking_type"],"unit"?: string,"updated_at"?: string,"updated_by"?: string | null,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "equipment_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_attributes": {
                  Row: {
                    "equipment_id": string,"id": string,"name": string,"sort_order": number,"unit": string | null,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "equipment_id": string,"id"?: string,"name": string,"sort_order"?: number,"unit"?: string | null,"value": string
                  }
                  Update: {
                    "equipment_id"?: string,"id"?: string,"name"?: string,"sort_order"?: number,"unit"?: string | null,"value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_attributes_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_attributes_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    }
                  ]
                },"equipment_categories": {
                  Row: {
                    "created_at": string,"created_by": string | null,"default_internal_cost_percent": number | null,"description": string | null,"icon": string | null,"id": string,"image_path": string | null,"is_active": boolean,"name": string,"parent_id": string | null,"slug": string,"sort_order": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"default_internal_cost_percent"?: number | null,"description"?: string | null,"icon"?: string | null,"id"?: string,"image_path"?: string | null,"is_active"?: boolean,"name": string,"parent_id"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"default_internal_cost_percent"?: number | null,"description"?: string | null,"icon"?: string | null,"id"?: string,"image_path"?: string | null,"is_active"?: boolean,"name"?: string,"parent_id"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_categories_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "equipment_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_categories_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_checkouts": {
                  Row: {
                    "checked_out_at": string | null,"checked_out_by": string | null,"checkout_number": string,"created_at": string,"created_by": string | null,"delivery_id": string | null,"id": string,"notes": string | null,"received_by_name": string | null,"received_by_signature_path": string | null,"scheduled_at": string | null,"source_id": string,"source_type": Database["public"]['Enums']["reservation_source"],"status": Database["public"]['Enums']["checkout_status"],"updated_at": string,"updated_by": string | null,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_out_at"?: string | null,"checked_out_by"?: string | null,"checkout_number": string,"created_at"?: string,"created_by"?: string | null,"delivery_id"?: string | null,"id"?: string,"notes"?: string | null,"received_by_name"?: string | null,"received_by_signature_path"?: string | null,"scheduled_at"?: string | null,"source_id": string,"source_type": Database["public"]['Enums']["reservation_source"],"status"?: Database["public"]['Enums']["checkout_status"],"updated_at"?: string,"updated_by"?: string | null,"warehouse_id": string
                  }
                  Update: {
                    "checked_out_at"?: string | null,"checked_out_by"?: string | null,"checkout_number"?: string,"created_at"?: string,"created_by"?: string | null,"delivery_id"?: string | null,"id"?: string,"notes"?: string | null,"received_by_name"?: string | null,"received_by_signature_path"?: string | null,"scheduled_at"?: string | null,"source_id"?: string,"source_type"?: Database["public"]['Enums']["reservation_source"],"status"?: Database["public"]['Enums']["checkout_status"],"updated_at"?: string,"updated_by"?: string | null,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_checkouts_checked_out_by_fkey"
      columns: ["checked_out_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_checkouts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_checkouts_delivery_fk"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_checkouts_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_checkouts_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_images": {
                  Row: {
                    "alt_text": string | null,"created_at": string,"created_by": string | null,"equipment_id": string,"height": number | null,"id": string,"is_primary": boolean,"mime_type": string | null,"size_bytes": number | null,"sort_order": number,"storage_bucket": string,"storage_path": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_text"?: string | null,"created_at"?: string,"created_by"?: string | null,"equipment_id": string,"height"?: number | null,"id"?: string,"is_primary"?: boolean,"mime_type"?: string | null,"size_bytes"?: number | null,"sort_order"?: number,"storage_bucket"?: string,"storage_path": string,"width"?: number | null
                  }
                  Update: {
                    "alt_text"?: string | null,"created_at"?: string,"created_by"?: string | null,"equipment_id"?: string,"height"?: number | null,"id"?: string,"is_primary"?: boolean,"mime_type"?: string | null,"size_bytes"?: number | null,"sort_order"?: number,"storage_bucket"?: string,"storage_path"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_images_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_images_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_images_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    }
                  ]
                },"equipment_inspections": {
                  Row: {
                    "allocation_id": string | null,"asset_id": string | null,"charge_amount": number | null,"charge_to_customer": boolean,"condition": Database["public"]['Enums']["asset_condition"] | null,"created_at": string,"damage_description": string | null,"equipment_id": string,"id": string,"inspected_at": string,"inspected_by": string | null,"photos": NonNullable<Json>,"quantity_damaged": number,"quantity_inspected": number,"quantity_missing": number,"quantity_ok": number,"repair_cost_estimate": number | null,"result": Database["public"]['Enums']["inspection_result"],"return_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allocation_id"?: string | null,"asset_id"?: string | null,"charge_amount"?: number | null,"charge_to_customer"?: boolean,"condition"?: Database["public"]['Enums']["asset_condition"] | null,"created_at"?: string,"damage_description"?: string | null,"equipment_id": string,"id"?: string,"inspected_at"?: string,"inspected_by"?: string | null,"photos"?: NonNullable<Json>,"quantity_damaged"?: number,"quantity_inspected": number,"quantity_missing"?: number,"quantity_ok"?: number,"repair_cost_estimate"?: number | null,"result"?: Database["public"]['Enums']["inspection_result"],"return_id"?: string | null
                  }
                  Update: {
                    "allocation_id"?: string | null,"asset_id"?: string | null,"charge_amount"?: number | null,"charge_to_customer"?: boolean,"condition"?: Database["public"]['Enums']["asset_condition"] | null,"created_at"?: string,"damage_description"?: string | null,"equipment_id"?: string,"id"?: string,"inspected_at"?: string,"inspected_by"?: string | null,"photos"?: NonNullable<Json>,"quantity_damaged"?: number,"quantity_inspected"?: number,"quantity_missing"?: number,"quantity_ok"?: number,"repair_cost_estimate"?: number | null,"result"?: Database["public"]['Enums']["inspection_result"],"return_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_inspections_allocation_id_fkey"
      columns: ["allocation_id"]
isOneToOne: false
      referencedRelation: "inventory_allocations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_inspections_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "inventory_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_inspections_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_inspections_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "equipment_inspections_inspected_by_fkey"
      columns: ["inspected_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_inspections_return_id_fkey"
      columns: ["return_id"]
isOneToOne: false
      referencedRelation: "equipment_returns"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_maintenance_records": {
                  Row: {
                    "asset_id": string | null,"completed_at": string | null,"cost": number | null,"created_at": string,"created_by": string | null,"description": string | null,"equipment_id": string,"id": string,"kind": Database["public"]['Enums']["maintenance_kind"],"outcome": string | null,"performed_by": string | null,"quantity": number,"reservation_id": string | null,"scheduled_period": unknown,"started_at": string | null,"status": Database["public"]['Enums']["maintenance_status"],"supplier_id": string | null,"updated_at": string,"updated_by": string | null,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id"?: string | null,"completed_at"?: string | null,"cost"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"equipment_id": string,"id"?: string,"kind"?: Database["public"]['Enums']["maintenance_kind"],"outcome"?: string | null,"performed_by"?: string | null,"quantity"?: number,"reservation_id"?: string | null,"scheduled_period": unknown,"started_at"?: string | null,"status"?: Database["public"]['Enums']["maintenance_status"],"supplier_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"warehouse_id": string
                  }
                  Update: {
                    "asset_id"?: string | null,"completed_at"?: string | null,"cost"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"equipment_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["maintenance_kind"],"outcome"?: string | null,"performed_by"?: string | null,"quantity"?: number,"reservation_id"?: string | null,"scheduled_period"?: unknown,"started_at"?: string | null,"status"?: Database["public"]['Enums']["maintenance_status"],"supplier_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_maintenance_records_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "inventory_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_maintenance_records_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_maintenance_records_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_maintenance_records_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "equipment_maintenance_records_performed_by_fkey"
      columns: ["performed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_maintenance_records_reservation_id_fkey"
      columns: ["reservation_id"]
isOneToOne: false
      referencedRelation: "inventory_reservations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_maintenance_records_supplier_fk"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_maintenance_records_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_maintenance_records_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_price_rules": {
                  Row: {
                    "category_id": string | null,"created_at": string,"created_by": string | null,"customer_type": Database["public"]['Enums']["customer_type"] | null,"equipment_id": string | null,"id": string,"is_active": boolean,"min_days": number | null,"min_quantity": number | null,"name": string,"percent_adjustment": number,"priority": number,"rule_type": Database["public"]['Enums']["price_rule_type"],"updated_at": string,"updated_by": string | null,"valid_from": string | null,"valid_to": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_type"?: Database["public"]['Enums']["customer_type"] | null,"equipment_id"?: string | null,"id"?: string,"is_active"?: boolean,"min_days"?: number | null,"min_quantity"?: number | null,"name": string,"percent_adjustment": number,"priority"?: number,"rule_type": Database["public"]['Enums']["price_rule_type"],"updated_at"?: string,"updated_by"?: string | null,"valid_from"?: string | null,"valid_to"?: string | null
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_type"?: Database["public"]['Enums']["customer_type"] | null,"equipment_id"?: string | null,"id"?: string,"is_active"?: boolean,"min_days"?: number | null,"min_quantity"?: number | null,"name"?: string,"percent_adjustment"?: number,"priority"?: number,"rule_type"?: Database["public"]['Enums']["price_rule_type"],"updated_at"?: string,"updated_by"?: string | null,"valid_from"?: string | null,"valid_to"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_price_rules_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "equipment_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_price_rules_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_price_rules_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_price_rules_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "equipment_price_rules_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_pricing": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"daily_price": number,"deposit_amount": number,"equipment_id": string,"id": string,"is_active": boolean,"monthly_price": number | null,"updated_at": string,"updated_by": string | null,"valid_from": string,"valid_to": string | null,"weekend_price": number | null,"weekly_price": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"daily_price": number,"deposit_amount"?: number,"equipment_id": string,"id"?: string,"is_active"?: boolean,"monthly_price"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"valid_from"?: string,"valid_to"?: string | null,"weekend_price"?: number | null,"weekly_price"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"daily_price"?: number,"deposit_amount"?: number,"equipment_id"?: string,"id"?: string,"is_active"?: boolean,"monthly_price"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"valid_from"?: string,"valid_to"?: string | null,"weekend_price"?: number | null,"weekly_price"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_pricing_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_pricing_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_pricing_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "equipment_pricing_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_returns": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"notes": string | null,"received_by": string | null,"return_number": string,"returned_at": string,"returned_by_name": string | null,"source_id": string,"source_type": Database["public"]['Enums']["reservation_source"],"status": Database["public"]['Enums']["return_status"],"updated_at": string,"updated_by": string | null,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string | null,"received_by"?: string | null,"return_number": string,"returned_at"?: string,"returned_by_name"?: string | null,"source_id": string,"source_type": Database["public"]['Enums']["reservation_source"],"status"?: Database["public"]['Enums']["return_status"],"updated_at"?: string,"updated_by"?: string | null,"warehouse_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string | null,"received_by"?: string | null,"return_number"?: string,"returned_at"?: string,"returned_by_name"?: string | null,"source_id"?: string,"source_type"?: Database["public"]['Enums']["reservation_source"],"status"?: Database["public"]['Enums']["return_status"],"updated_at"?: string,"updated_by"?: string | null,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_returns_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_returns_received_by_fkey"
      columns: ["received_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_returns_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_returns_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"event_briefs": {
                  Row: {
                    "assigned_to": string | null,"brief_number": string,"catering_requirements": string | null,"city": string | null,"company_name": string | null,"contact_email": string | null,"contact_name": string,"contact_phone": string | null,"converted_project_id": string | null,"created_at": string,"created_by": string | null,"creative_direction": string | null,"currency": string,"customer_id": string | null,"customer_type": Database["public"]['Enums']["customer_type"] | null,"declined_reason": string | null,"duration_hours": number | null,"entertainment_requirements": string | null,"estimated_budget": number | null,"event_date": string | null,"event_end_date": string | null,"event_type": Database["public"]['Enums']["event_type"],"expected_attendees": number | null,"furniture_requirements": string | null,"id": string,"idempotency_key": string | null,"internal_notes": string | null,"ip_address": string | null,"lead_id": string | null,"led_requirements": string | null,"lighting_requirements": string | null,"location_address": Json | null,"location_name": string | null,"metadata": NonNullable<Json>,"notes": string | null,"objectives": string | null,"reference_files": NonNullable<Json>,"sound_requirements": string | null,"source": Database["public"]['Enums']["request_source"],"stage_requirements": string | null,"start_time": string | null,"status": Database["public"]['Enums']["event_brief_status"],"technical_requirements": string | null,"title": string,"updated_at": string,"updated_by": string | null,"user_agent": string | null,"venue_needed": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"brief_number": string,"catering_requirements"?: string | null,"city"?: string | null,"company_name"?: string | null,"contact_email"?: string | null,"contact_name": string,"contact_phone"?: string | null,"converted_project_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"creative_direction"?: string | null,"currency"?: string,"customer_id"?: string | null,"customer_type"?: Database["public"]['Enums']["customer_type"] | null,"declined_reason"?: string | null,"duration_hours"?: number | null,"entertainment_requirements"?: string | null,"estimated_budget"?: number | null,"event_date"?: string | null,"event_end_date"?: string | null,"event_type"?: Database["public"]['Enums']["event_type"],"expected_attendees"?: number | null,"furniture_requirements"?: string | null,"id"?: string,"idempotency_key"?: string | null,"internal_notes"?: string | null,"ip_address"?: string | null,"lead_id"?: string | null,"led_requirements"?: string | null,"lighting_requirements"?: string | null,"location_address"?: Json | null,"location_name"?: string | null,"metadata"?: NonNullable<Json>,"notes"?: string | null,"objectives"?: string | null,"reference_files"?: NonNullable<Json>,"sound_requirements"?: string | null,"source"?: Database["public"]['Enums']["request_source"],"stage_requirements"?: string | null,"start_time"?: string | null,"status"?: Database["public"]['Enums']["event_brief_status"],"technical_requirements"?: string | null,"title": string,"updated_at"?: string,"updated_by"?: string | null,"user_agent"?: string | null,"venue_needed"?: boolean
                  }
                  Update: {
                    "assigned_to"?: string | null,"brief_number"?: string,"catering_requirements"?: string | null,"city"?: string | null,"company_name"?: string | null,"contact_email"?: string | null,"contact_name"?: string,"contact_phone"?: string | null,"converted_project_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"creative_direction"?: string | null,"currency"?: string,"customer_id"?: string | null,"customer_type"?: Database["public"]['Enums']["customer_type"] | null,"declined_reason"?: string | null,"duration_hours"?: number | null,"entertainment_requirements"?: string | null,"estimated_budget"?: number | null,"event_date"?: string | null,"event_end_date"?: string | null,"event_type"?: Database["public"]['Enums']["event_type"],"expected_attendees"?: number | null,"furniture_requirements"?: string | null,"id"?: string,"idempotency_key"?: string | null,"internal_notes"?: string | null,"ip_address"?: string | null,"lead_id"?: string | null,"led_requirements"?: string | null,"lighting_requirements"?: string | null,"location_address"?: Json | null,"location_name"?: string | null,"metadata"?: NonNullable<Json>,"notes"?: string | null,"objectives"?: string | null,"reference_files"?: NonNullable<Json>,"sound_requirements"?: string | null,"source"?: Database["public"]['Enums']["request_source"],"stage_requirements"?: string | null,"start_time"?: string | null,"status"?: Database["public"]['Enums']["event_brief_status"],"technical_requirements"?: string | null,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_agent"?: string | null,"venue_needed"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_briefs_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_briefs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_briefs_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_briefs_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_briefs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_budget_items": {
                  Row: {
                    "actual_cost": number,"budget_id": string,"category": Database["public"]['Enums']["proposal_item_category"],"created_at": string,"description": string,"equipment_id": string | null,"estimated_cost": number,"estimated_unit_cost": number,"id": string,"notes": string | null,"proposal_item_id": string | null,"quantity": number,"revenue": number,"sort_order": number,"supplier_id": string | null,"unit": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_cost"?: number,"budget_id": string,"category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description": string,"equipment_id"?: string | null,"estimated_cost"?: number,"estimated_unit_cost"?: number,"id"?: string,"notes"?: string | null,"proposal_item_id"?: string | null,"quantity"?: number,"revenue"?: number,"sort_order"?: number,"supplier_id"?: string | null,"unit"?: string,"updated_at"?: string
                  }
                  Update: {
                    "actual_cost"?: number,"budget_id"?: string,"category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description"?: string,"equipment_id"?: string | null,"estimated_cost"?: number,"estimated_unit_cost"?: number,"id"?: string,"notes"?: string | null,"proposal_item_id"?: string | null,"quantity"?: number,"revenue"?: number,"sort_order"?: number,"supplier_id"?: string | null,"unit"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_budget_items_budget_id_fkey"
      columns: ["budget_id"]
isOneToOne: false
      referencedRelation: "event_budgets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_budget_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_budget_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "event_budget_items_proposal_item_id_fkey"
      columns: ["proposal_item_id"]
isOneToOne: false
      referencedRelation: "event_proposal_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_budget_items_supplier_fk"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"event_budgets": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"created_at": string,"created_by": string | null,"currency": string,"expected_margin_percent": number,"id": string,"notes": string | null,"project_id": string,"source_version_id": string | null,"status": Database["public"]['Enums']["budget_status"],"total_actual_cost": number,"total_estimated_cost": number,"total_revenue": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"expected_margin_percent"?: number,"id"?: string,"notes"?: string | null,"project_id": string,"source_version_id"?: string | null,"status"?: Database["public"]['Enums']["budget_status"],"total_actual_cost"?: number,"total_estimated_cost"?: number,"total_revenue"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"expected_margin_percent"?: number,"id"?: string,"notes"?: string | null,"project_id"?: string,"source_version_id"?: string | null,"status"?: Database["public"]['Enums']["budget_status"],"total_actual_cost"?: number,"total_estimated_cost"?: number,"total_revenue"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_budgets_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_budgets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_budgets_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_budgets_source_version_id_fkey"
      columns: ["source_version_id"]
isOneToOne: false
      referencedRelation: "event_proposal_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_budgets_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_checklist_items": {
                  Row: {
                    "checklist_id": string,"created_at": string,"done_at": string | null,"done_by": string | null,"id": string,"is_done": boolean,"label": string,"notes": string | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checklist_id": string,"created_at"?: string,"done_at"?: string | null,"done_by"?: string | null,"id"?: string,"is_done"?: boolean,"label": string,"notes"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "checklist_id"?: string,"created_at"?: string,"done_at"?: string | null,"done_by"?: string | null,"id"?: string,"is_done"?: boolean,"label"?: string,"notes"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_checklist_items_checklist_id_fkey"
      columns: ["checklist_id"]
isOneToOne: false
      referencedRelation: "event_checklists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_checklist_items_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_checklists": {
                  Row: {
                    "created_at": string,"id": string,"kind": Database["public"]['Enums']["checklist_kind"],"project_id": string,"sort_order": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["checklist_kind"],"project_id": string,"sort_order"?: number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["checklist_kind"],"project_id"?: string,"sort_order"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_checklists_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"event_equipment_requirements": {
                  Row: {
                    "created_at": string,"ends_at": string,"equipment_id": string,"id": string,"internal_cost": number,"notes": string | null,"project_id": string,"proposal_item_id": string | null,"quantity": number,"starts_at": string,"status": Database["public"]['Enums']["requirement_status"],"updated_at": string,"warehouse_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at": string,"equipment_id": string,"id"?: string,"internal_cost"?: number,"notes"?: string | null,"project_id": string,"proposal_item_id"?: string | null,"quantity": number,"starts_at": string,"status"?: Database["public"]['Enums']["requirement_status"],"updated_at"?: string,"warehouse_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string,"equipment_id"?: string,"id"?: string,"internal_cost"?: number,"notes"?: string | null,"project_id"?: string,"proposal_item_id"?: string | null,"quantity"?: number,"starts_at"?: string,"status"?: Database["public"]['Enums']["requirement_status"],"updated_at"?: string,"warehouse_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_equipment_requirements_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_equipment_requirements_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "event_equipment_requirements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_equipment_requirements_proposal_item_id_fkey"
      columns: ["proposal_item_id"]
isOneToOne: false
      referencedRelation: "event_proposal_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_equipment_requirements_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"event_incidents": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"occurred_at": string,"project_id": string,"reported_by": string | null,"resolution": string | null,"resolved_at": string | null,"severity": Database["public"]['Enums']["incident_severity"],"status": Database["public"]['Enums']["incident_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"occurred_at"?: string,"project_id": string,"reported_by"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"severity"?: Database["public"]['Enums']["incident_severity"],"status"?: Database["public"]['Enums']["incident_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"occurred_at"?: string,"project_id"?: string,"reported_by"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"severity"?: Database["public"]['Enums']["incident_severity"],"status"?: Database["public"]['Enums']["incident_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_incidents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_incidents_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_milestones": {
                  Row: {
                    "completed_at": string | null,"completed_by": string | null,"created_at": string,"description": string | null,"due_at": string | null,"id": string,"kind": string,"project_id": string,"sort_order": number,"status": Database["public"]['Enums']["milestone_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"description"?: string | null,"due_at"?: string | null,"id"?: string,"kind"?: string,"project_id": string,"sort_order"?: number,"status"?: Database["public"]['Enums']["milestone_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"description"?: string | null,"due_at"?: string | null,"id"?: string,"kind"?: string,"project_id"?: string,"sort_order"?: number,"status"?: Database["public"]['Enums']["milestone_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_milestones_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_milestones_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"event_project_activity_logs": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": number,"message": string,"metadata": NonNullable<Json>,"project_id": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: never,"message": string,"metadata"?: NonNullable<Json>,"project_id": string,"type"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: never,"message"?: string,"metadata"?: NonNullable<Json>,"project_id"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_project_activity_logs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_project_activity_logs_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"event_project_contacts": {
                  Row: {
                    "created_at": string,"email": string | null,"id": string,"is_emergency": boolean,"name": string,"notes": string | null,"phone": string | null,"project_id": string,"role": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"is_emergency"?: boolean,"name": string,"notes"?: string | null,"phone"?: string | null,"project_id": string,"role"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"is_emergency"?: boolean,"name"?: string,"notes"?: string | null,"phone"?: string | null,"project_id"?: string,"role"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_project_contacts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"event_project_documents": {
                  Row: {
                    "created_at": string,"document_id": string | null,"id": string,"kind": string,"mime_type": string | null,"project_id": string,"size_bytes": number | null,"storage_bucket": string,"storage_path": string,"title": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"document_id"?: string | null,"id"?: string,"kind"?: string,"mime_type"?: string | null,"project_id": string,"size_bytes"?: number | null,"storage_bucket"?: string,"storage_path": string,"title": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"document_id"?: string | null,"id"?: string,"kind"?: string,"mime_type"?: string | null,"project_id"?: string,"size_bytes"?: number | null,"storage_bucket"?: string,"storage_path"?: string,"title"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_project_documents_document_fk"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_project_documents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_project_documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_projects": {
                  Row: {
                    "actual_cost": number,"approved_at": string | null,"approved_by": string | null,"approved_proposal_id": string | null,"approved_version_id": string | null,"brief_id": string | null,"cancellation_reason": string | null,"cancelled_at": string | null,"city": string | null,"closed_at": string | null,"contact_id": string | null,"contract_value": number,"created_at": string,"created_by": string | null,"currency": string,"customer_id": string,"description": string | null,"dismantle_ends_at": string | null,"ends_at": string | null,"estimated_cost": number,"event_type": Database["public"]['Enums']["event_type"],"expected_attendees": number | null,"id": string,"internal_notes": string | null,"lead_id": string | null,"lost_reason": string | null,"metadata": NonNullable<Json>,"project_manager_id": string | null,"project_number": string,"risk_notes": string | null,"sales_owner_id": string | null,"setup_starts_at": string | null,"starts_at": string | null,"status": Database["public"]['Enums']["event_project_status"],"title": string,"updated_at": string,"updated_by": string | null,"venue_address": Json | null,"venue_name": string | null,"warehouse_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_cost"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"approved_proposal_id"?: string | null,"approved_version_id"?: string | null,"brief_id"?: string | null,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"city"?: string | null,"closed_at"?: string | null,"contact_id"?: string | null,"contract_value"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id": string,"description"?: string | null,"dismantle_ends_at"?: string | null,"ends_at"?: string | null,"estimated_cost"?: number,"event_type"?: Database["public"]['Enums']["event_type"],"expected_attendees"?: number | null,"id"?: string,"internal_notes"?: string | null,"lead_id"?: string | null,"lost_reason"?: string | null,"metadata"?: NonNullable<Json>,"project_manager_id"?: string | null,"project_number": string,"risk_notes"?: string | null,"sales_owner_id"?: string | null,"setup_starts_at"?: string | null,"starts_at"?: string | null,"status"?: Database["public"]['Enums']["event_project_status"],"title": string,"updated_at"?: string,"updated_by"?: string | null,"venue_address"?: Json | null,"venue_name"?: string | null,"warehouse_id"?: string | null
                  }
                  Update: {
                    "actual_cost"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"approved_proposal_id"?: string | null,"approved_version_id"?: string | null,"brief_id"?: string | null,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"city"?: string | null,"closed_at"?: string | null,"contact_id"?: string | null,"contract_value"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string,"description"?: string | null,"dismantle_ends_at"?: string | null,"ends_at"?: string | null,"estimated_cost"?: number,"event_type"?: Database["public"]['Enums']["event_type"],"expected_attendees"?: number | null,"id"?: string,"internal_notes"?: string | null,"lead_id"?: string | null,"lost_reason"?: string | null,"metadata"?: NonNullable<Json>,"project_manager_id"?: string | null,"project_number"?: string,"risk_notes"?: string | null,"sales_owner_id"?: string | null,"setup_starts_at"?: string | null,"starts_at"?: string | null,"status"?: Database["public"]['Enums']["event_project_status"],"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"venue_address"?: Json | null,"venue_name"?: string | null,"warehouse_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_projects_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_brief_id_fkey"
      columns: ["brief_id"]
isOneToOne: false
      referencedRelation: "event_briefs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "customer_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_project_manager_id_fkey"
      columns: ["project_manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_sales_owner_id_fkey"
      columns: ["sales_owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_projects_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"event_proposal_items": {
                  Row: {
                    "category": Database["public"]['Enums']["proposal_item_category"],"created_at": string,"description": string,"discount": number,"discount_amount": number,"discount_percent": number,"duration": number,"equipment_id": string | null,"gross": number,"id": string,"is_optional": boolean,"margin_percent": number,"net": number,"notes": string | null,"quantity": number,"section_id": string | null,"sort_order": number,"staff_role": string | null,"supplier_id": string | null,"tax": number,"tax_rate_id": string | null,"tax_rate_percent": number,"total": number,"total_cost": number,"unit": string,"unit_cost": number,"unit_price": number,"updated_at": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description": string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"duration"?: number,"equipment_id"?: string | null,"gross"?: number,"id"?: string,"is_optional"?: boolean,"margin_percent"?: number,"net"?: number,"notes"?: string | null,"quantity"?: number,"section_id"?: string | null,"sort_order"?: number,"staff_role"?: string | null,"supplier_id"?: string | null,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"total_cost"?: number,"unit"?: string,"unit_cost"?: number,"unit_price"?: number,"updated_at"?: string,"version_id": string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description"?: string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"duration"?: number,"equipment_id"?: string | null,"gross"?: number,"id"?: string,"is_optional"?: boolean,"margin_percent"?: number,"net"?: number,"notes"?: string | null,"quantity"?: number,"section_id"?: string | null,"sort_order"?: number,"staff_role"?: string | null,"supplier_id"?: string | null,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"total_cost"?: number,"unit"?: string,"unit_cost"?: number,"unit_price"?: number,"updated_at"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_proposal_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposal_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "event_proposal_items_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "event_proposal_sections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposal_items_supplier_fk"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposal_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposal_items_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "event_proposal_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"event_proposal_sections": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"sort_order": number,"title": string,"updated_at": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"sort_order"?: number,"title": string,"updated_at"?: string,"version_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"sort_order"?: number,"title"?: string,"updated_at"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_proposal_sections_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "event_proposal_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"event_proposal_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"discount_total": number,"document_id": string | null,"expected_margin_percent": number,"expected_profit": number,"id": string,"issued_at": string | null,"net_total": number,"proposal_id": string,"status": Database["public"]['Enums']["proposal_version_status"],"subtotal": number,"summary": string | null,"tax_total": number,"total": number,"total_cost": number,"updated_at": string,"updated_by": string | null,"version_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"discount_total"?: number,"document_id"?: string | null,"expected_margin_percent"?: number,"expected_profit"?: number,"id"?: string,"issued_at"?: string | null,"net_total"?: number,"proposal_id": string,"status"?: Database["public"]['Enums']["proposal_version_status"],"subtotal"?: number,"summary"?: string | null,"tax_total"?: number,"total"?: number,"total_cost"?: number,"updated_at"?: string,"updated_by"?: string | null,"version_number": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"discount_total"?: number,"document_id"?: string | null,"expected_margin_percent"?: number,"expected_profit"?: number,"id"?: string,"issued_at"?: string | null,"net_total"?: number,"proposal_id"?: string,"status"?: Database["public"]['Enums']["proposal_version_status"],"subtotal"?: number,"summary"?: string | null,"tax_total"?: number,"total"?: number,"total_cost"?: number,"updated_at"?: string,"updated_by"?: string | null,"version_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_proposal_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposal_versions_document_fk"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposal_versions_proposal_id_fkey"
      columns: ["proposal_id"]
isOneToOne: false
      referencedRelation: "event_proposals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposal_versions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_proposals": {
                  Row: {
                    "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,"acceptance_notes": string | null,"acceptance_recorded_by": string | null,"accepted_at": string | null,"accepted_by_name": string | null,"created_at": string,"created_by": string | null,"currency": string,"current_version_id": string | null,"customer_id": string,"id": string,"internal_notes": string | null,"notes": string | null,"payment_terms": string | null,"project_id": string,"proposal_number": string,"rejected_at": string | null,"rejection_reason": string | null,"sent_at": string | null,"sent_to_email": string | null,"status": Database["public"]['Enums']["quotation_status"],"terms_and_conditions": string | null,"title": string,"updated_at": string,"updated_by": string | null,"valid_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "acceptance_method"?: Database["public"]['Enums']["acceptance_method"] | null,"acceptance_notes"?: string | null,"acceptance_recorded_by"?: string | null,"accepted_at"?: string | null,"accepted_by_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"current_version_id"?: string | null,"customer_id": string,"id"?: string,"internal_notes"?: string | null,"notes"?: string | null,"payment_terms"?: string | null,"project_id": string,"proposal_number": string,"rejected_at"?: string | null,"rejection_reason"?: string | null,"sent_at"?: string | null,"sent_to_email"?: string | null,"status"?: Database["public"]['Enums']["quotation_status"],"terms_and_conditions"?: string | null,"title": string,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null
                  }
                  Update: {
                    "acceptance_method"?: Database["public"]['Enums']["acceptance_method"] | null,"acceptance_notes"?: string | null,"acceptance_recorded_by"?: string | null,"accepted_at"?: string | null,"accepted_by_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"current_version_id"?: string | null,"customer_id"?: string,"id"?: string,"internal_notes"?: string | null,"notes"?: string | null,"payment_terms"?: string | null,"project_id"?: string,"proposal_number"?: string,"rejected_at"?: string | null,"rejection_reason"?: string | null,"sent_at"?: string | null,"sent_to_email"?: string | null,"status"?: Database["public"]['Enums']["quotation_status"],"terms_and_conditions"?: string | null,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_proposals_acceptance_recorded_by_fkey"
      columns: ["acceptance_recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposals_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposals_current_version_fk"
      columns: ["current_version_id"]
isOneToOne: false
      referencedRelation: "event_proposal_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposals_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposals_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_proposals_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_staff_requirements": {
                  Row: {
                    "budgeted_cost": number,"created_at": string,"ends_at": string,"headcount": number,"id": string,"notes": string | null,"project_id": string,"proposal_item_id": string | null,"role_title": string,"skill_code": string | null,"starts_at": string,"status": Database["public"]['Enums']["requirement_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "budgeted_cost"?: number,"created_at"?: string,"ends_at": string,"headcount"?: number,"id"?: string,"notes"?: string | null,"project_id": string,"proposal_item_id"?: string | null,"role_title": string,"skill_code"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["requirement_status"],"updated_at"?: string
                  }
                  Update: {
                    "budgeted_cost"?: number,"created_at"?: string,"ends_at"?: string,"headcount"?: number,"id"?: string,"notes"?: string | null,"project_id"?: string,"proposal_item_id"?: string | null,"role_title"?: string,"skill_code"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["requirement_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_staff_requirements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_staff_requirements_proposal_item_id_fkey"
      columns: ["proposal_item_id"]
isOneToOne: false
      referencedRelation: "event_proposal_items"
      referencedColumns: ["id"]
    }
                  ]
                },"event_supplier_requirements": {
                  Row: {
                    "category": Database["public"]['Enums']["proposal_item_category"],"created_at": string,"description": string,"estimated_cost": number,"id": string,"notes": string | null,"project_id": string,"proposal_item_id": string | null,"purchase_order_id": string | null,"quantity": number,"status": Database["public"]['Enums']["requirement_status"],"supplier_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description": string,"estimated_cost"?: number,"id"?: string,"notes"?: string | null,"project_id": string,"proposal_item_id"?: string | null,"purchase_order_id"?: string | null,"quantity"?: number,"status"?: Database["public"]['Enums']["requirement_status"],"supplier_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description"?: string,"estimated_cost"?: number,"id"?: string,"notes"?: string | null,"project_id"?: string,"proposal_item_id"?: string | null,"purchase_order_id"?: string | null,"quantity"?: number,"status"?: Database["public"]['Enums']["requirement_status"],"supplier_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_supplier_requirements_po_fk"
      columns: ["purchase_order_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_supplier_requirements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_supplier_requirements_proposal_item_id_fkey"
      columns: ["proposal_item_id"]
isOneToOne: false
      referencedRelation: "event_proposal_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_supplier_requirements_supplier_fk"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"event_task_comments": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"task_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_task_comments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_task_comments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "event_tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"event_tasks": {
                  Row: {
                    "assignee_id": string | null,"category": string,"completed_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"due_at": string | null,"estimated_hours": number | null,"id": string,"is_event_day": boolean,"milestone_id": string | null,"priority": Database["public"]['Enums']["task_priority"],"project_id": string,"sort_order": number,"started_at": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_id"?: string | null,"category"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_at"?: string | null,"estimated_hours"?: number | null,"id"?: string,"is_event_day"?: boolean,"milestone_id"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"project_id": string,"sort_order"?: number,"started_at"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "assignee_id"?: string | null,"category"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_at"?: string | null,"estimated_hours"?: number | null,"id"?: string,"is_event_day"?: boolean,"milestone_id"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"project_id"?: string,"sort_order"?: number,"started_at"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_tasks_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_tasks_milestone_id_fkey"
      columns: ["milestone_id"]
isOneToOne: false
      referencedRelation: "event_milestones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_tasks_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_tasks_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_timeline_entries": {
                  Row: {
                    "created_at": string,"ends_at": string | null,"id": string,"kind": Database["public"]['Enums']["timeline_kind"],"notes": string | null,"project_id": string,"responsible_id": string | null,"sort_order": number,"starts_at": string,"status": Database["public"]['Enums']["timeline_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["timeline_kind"],"notes"?: string | null,"project_id": string,"responsible_id"?: string | null,"sort_order"?: number,"starts_at": string,"status"?: Database["public"]['Enums']["timeline_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["timeline_kind"],"notes"?: string | null,"project_id"?: string,"responsible_id"?: string | null,"sort_order"?: number,"starts_at"?: string,"status"?: Database["public"]['Enums']["timeline_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_timeline_entries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_timeline_entries_responsible_id_fkey"
      columns: ["responsible_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_categories": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"parent_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"parent_id"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"parent_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"approved_at": string | null,"approved_by": string | null,"budget_item_id": string | null,"category_id": string | null,"created_at": string,"created_by": string | null,"currency": string,"description": string,"event_project_id": string | null,"expense_date": string,"expense_number": string,"id": string,"notes": string | null,"paid_at": string | null,"paid_from_account_id": string | null,"payment_id": string | null,"receipt_path": string | null,"rejection_reason": string | null,"rental_order_id": string | null,"status": Database["public"]['Enums']["expense_status"],"submitted_at": string | null,"submitted_by": string | null,"supplier_id": string | null,"tax_amount": number,"total": number | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"approved_at"?: string | null,"approved_by"?: string | null,"budget_item_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description": string,"event_project_id"?: string | null,"expense_date"?: string,"expense_number": string,"id"?: string,"notes"?: string | null,"paid_at"?: string | null,"paid_from_account_id"?: string | null,"payment_id"?: string | null,"receipt_path"?: string | null,"rejection_reason"?: string | null,"rental_order_id"?: string | null,"status"?: Database["public"]['Enums']["expense_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"supplier_id"?: string | null,"tax_amount"?: number,"total"?: never,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"budget_item_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string,"event_project_id"?: string | null,"expense_date"?: string,"expense_number"?: string,"id"?: string,"notes"?: string | null,"paid_at"?: string | null,"paid_from_account_id"?: string | null,"payment_id"?: string | null,"receipt_path"?: string | null,"rejection_reason"?: string | null,"rental_order_id"?: string | null,"status"?: Database["public"]['Enums']["expense_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"supplier_id"?: string | null,"tax_amount"?: number,"total"?: never,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_budget_item_id_fkey"
      columns: ["budget_item_id"]
isOneToOne: false
      referencedRelation: "event_budget_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_paid_from_account_id_fkey"
      columns: ["paid_from_account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_accounts": {
                  Row: {
                    "bank_name": string | null,"bic": string | null,"code": string,"created_at": string,"currency": string,"iban": string | null,"id": string,"is_active": boolean,"is_default": boolean,"name": string,"notes": string | null,"opening_balance": number,"type": Database["public"]['Enums']["account_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_name"?: string | null,"bic"?: string | null,"code": string,"created_at"?: string,"currency"?: string,"iban"?: string | null,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"name": string,"notes"?: string | null,"opening_balance"?: number,"type"?: Database["public"]['Enums']["account_type"],"updated_at"?: string
                  }
                  Update: {
                    "bank_name"?: string | null,"bic"?: string | null,"code"?: string,"created_at"?: string,"currency"?: string,"iban"?: string | null,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"name"?: string,"notes"?: string | null,"opening_balance"?: number,"type"?: Database["public"]['Enums']["account_type"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"financial_transactions": {
                  Row: {
                    "account_id": string | null,"amount": number,"created_at": string,"created_by": string | null,"currency": string,"description": string | null,"id": string,"occurred_at": string,"reference_id": string | null,"reference_type": string | null,"type": Database["public"]['Enums']["transaction_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"amount": number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"id"?: string,"occurred_at"?: string,"reference_id"?: string | null,"reference_type"?: string | null,"type": Database["public"]['Enums']["transaction_type"]
                  }
                  Update: {
                    "account_id"?: string | null,"amount"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"id"?: string,"occurred_at"?: string,"reference_id"?: string | null,"reference_type"?: string | null,"type"?: Database["public"]['Enums']["transaction_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_transactions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"freelancers": {
                  Row: {
                    "city": string | null,"company_name": string | null,"created_at": string,"created_by": string | null,"currency": string,"daily_rate": number | null,"email": string | null,"first_name": string,"freelancer_number": string,"hourly_rate": number | null,"id": string,"is_active": boolean,"last_name": string,"metadata": NonNullable<Json>,"notes": string | null,"phone": string | null,"profile_id": string | null,"rating": number | null,"specialty": string | null,"tax_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"company_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"daily_rate"?: number | null,"email"?: string | null,"first_name": string,"freelancer_number": string,"hourly_rate"?: number | null,"id"?: string,"is_active"?: boolean,"last_name": string,"metadata"?: NonNullable<Json>,"notes"?: string | null,"phone"?: string | null,"profile_id"?: string | null,"rating"?: number | null,"specialty"?: string | null,"tax_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "city"?: string | null,"company_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"daily_rate"?: number | null,"email"?: string | null,"first_name"?: string,"freelancer_number"?: string,"hourly_rate"?: number | null,"id"?: string,"is_active"?: boolean,"last_name"?: string,"metadata"?: NonNullable<Json>,"notes"?: string | null,"phone"?: string | null,"profile_id"?: string | null,"rating"?: number | null,"specialty"?: string | null,"tax_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "freelancers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "freelancers_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "freelancers_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"idempotency_keys": {
                  Row: {
                    "created_at": string,"expires_at": string,"key": string,"request_hash": string,"response_body": Json | null,"response_status": number | null,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at"?: string,"key": string,"request_hash": string,"response_body"?: Json | null,"response_status"?: number | null,"scope": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"key"?: string,"request_hash"?: string,"response_body"?: Json | null,"response_status"?: number | null,"scope"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inventory_allocations": {
                  Row: {
                    "allocated_at": string,"allocated_by": string | null,"asset_id": string | null,"checked_out_at": string | null,"checkout_id": string | null,"created_at": string,"id": string,"notes": string | null,"quantity": number,"quantity_returned": number,"reservation_id": string,"return_id": string | null,"returned_at": string | null,"status": Database["public"]['Enums']["allocation_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allocated_at"?: string,"allocated_by"?: string | null,"asset_id"?: string | null,"checked_out_at"?: string | null,"checkout_id"?: string | null,"created_at"?: string,"id"?: string,"notes"?: string | null,"quantity": number,"quantity_returned"?: number,"reservation_id": string,"return_id"?: string | null,"returned_at"?: string | null,"status"?: Database["public"]['Enums']["allocation_status"],"updated_at"?: string
                  }
                  Update: {
                    "allocated_at"?: string,"allocated_by"?: string | null,"asset_id"?: string | null,"checked_out_at"?: string | null,"checkout_id"?: string | null,"created_at"?: string,"id"?: string,"notes"?: string | null,"quantity"?: number,"quantity_returned"?: number,"reservation_id"?: string,"return_id"?: string | null,"returned_at"?: string | null,"status"?: Database["public"]['Enums']["allocation_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_allocations_allocated_by_fkey"
      columns: ["allocated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_allocations_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "inventory_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_allocations_checkout_id_fkey"
      columns: ["checkout_id"]
isOneToOne: false
      referencedRelation: "equipment_checkouts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_allocations_reservation_id_fkey"
      columns: ["reservation_id"]
isOneToOne: false
      referencedRelation: "inventory_reservations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_allocations_return_id_fkey"
      columns: ["return_id"]
isOneToOne: false
      referencedRelation: "equipment_returns"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_assets": {
                  Row: {
                    "asset_tag": string,"condition": Database["public"]['Enums']["asset_condition"],"created_at": string,"created_by": string | null,"equipment_id": string,"hours_used": number,"id": string,"last_inspection_at": string | null,"location_id": string | null,"metadata": NonNullable<Json>,"next_maintenance_at": string | null,"notes": string | null,"purchase_date": string | null,"purchase_price": number | null,"serial_number": string | null,"status": Database["public"]['Enums']["asset_status"],"supplier_name": string | null,"updated_at": string,"updated_by": string | null,"warehouse_id": string,"warranty_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_tag": string,"condition"?: Database["public"]['Enums']["asset_condition"],"created_at"?: string,"created_by"?: string | null,"equipment_id": string,"hours_used"?: number,"id"?: string,"last_inspection_at"?: string | null,"location_id"?: string | null,"metadata"?: NonNullable<Json>,"next_maintenance_at"?: string | null,"notes"?: string | null,"purchase_date"?: string | null,"purchase_price"?: number | null,"serial_number"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"supplier_name"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"warehouse_id": string,"warranty_until"?: string | null
                  }
                  Update: {
                    "asset_tag"?: string,"condition"?: Database["public"]['Enums']["asset_condition"],"created_at"?: string,"created_by"?: string | null,"equipment_id"?: string,"hours_used"?: number,"id"?: string,"last_inspection_at"?: string | null,"location_id"?: string | null,"metadata"?: NonNullable<Json>,"next_maintenance_at"?: string | null,"notes"?: string | null,"purchase_date"?: string | null,"purchase_price"?: number | null,"serial_number"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"supplier_name"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"warehouse_id"?: string,"warranty_until"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_assets_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_assets_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "inventory_assets_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "warehouse_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_assets_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_assets_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_balances": {
                  Row: {
                    "equipment_id": string,"quantity_on_hand": number,"quantity_total": number,"updated_at": string,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "equipment_id": string,"quantity_on_hand"?: number,"quantity_total"?: number,"updated_at"?: string,"warehouse_id": string
                  }
                  Update: {
                    "equipment_id"?: string,"quantity_on_hand"?: number,"quantity_total"?: number,"updated_at"?: string,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_balances_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_balances_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "inventory_balances_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "asset_id": string | null,"counterpart_warehouse_id": string | null,"created_at": string,"created_by": string | null,"equipment_id": string,"id": string,"movement_type": Database["public"]['Enums']["movement_type"],"occurred_at": string,"quantity": number,"reason": string | null,"reference_id": string | null,"reference_type": string | null,"unit_cost": number | null,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id"?: string | null,"counterpart_warehouse_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"equipment_id": string,"id"?: string,"movement_type": Database["public"]['Enums']["movement_type"],"occurred_at"?: string,"quantity": number,"reason"?: string | null,"reference_id"?: string | null,"reference_type"?: string | null,"unit_cost"?: number | null,"warehouse_id": string
                  }
                  Update: {
                    "asset_id"?: string | null,"counterpart_warehouse_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"equipment_id"?: string,"id"?: string,"movement_type"?: Database["public"]['Enums']["movement_type"],"occurred_at"?: string,"quantity"?: number,"reason"?: string | null,"reference_id"?: string | null,"reference_type"?: string | null,"unit_cost"?: number | null,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "inventory_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_counterpart_warehouse_id_fkey"
      columns: ["counterpart_warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "inventory_movements_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_reservations": {
                  Row: {
                    "asset_id": string | null,"created_at": string,"created_by": string | null,"equipment_id": string,"expires_at": string | null,"id": string,"notes": string | null,"period": unknown,"quantity": number,"release_reason": string | null,"released_at": string | null,"source_id": string,"source_line_id": string | null,"source_type": Database["public"]['Enums']["reservation_source"],"status": Database["public"]['Enums']["reservation_status"],"updated_at": string,"updated_by": string | null,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"equipment_id": string,"expires_at"?: string | null,"id"?: string,"notes"?: string | null,"period": unknown,"quantity": number,"release_reason"?: string | null,"released_at"?: string | null,"source_id": string,"source_line_id"?: string | null,"source_type": Database["public"]['Enums']["reservation_source"],"status"?: Database["public"]['Enums']["reservation_status"],"updated_at"?: string,"updated_by"?: string | null,"warehouse_id": string
                  }
                  Update: {
                    "asset_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"equipment_id"?: string,"expires_at"?: string | null,"id"?: string,"notes"?: string | null,"period"?: unknown,"quantity"?: number,"release_reason"?: string | null,"released_at"?: string | null,"source_id"?: string,"source_line_id"?: string | null,"source_type"?: Database["public"]['Enums']["reservation_source"],"status"?: Database["public"]['Enums']["reservation_status"],"updated_at"?: string,"updated_by"?: string | null,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_reservations_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "inventory_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_reservations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_reservations_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_reservations_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "inventory_reservations_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_reservations_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_transfer_items": {
                  Row: {
                    "asset_id": string | null,"equipment_id": string,"id": string,"quantity": number,"transfer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id"?: string | null,"equipment_id": string,"id"?: string,"quantity": number,"transfer_id": string
                  }
                  Update: {
                    "asset_id"?: string | null,"equipment_id"?: string,"id"?: string,"quantity"?: number,"transfer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_transfer_items_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "inventory_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_transfer_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_transfer_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "inventory_transfer_items_transfer_id_fkey"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "inventory_transfers"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_transfers": {
                  Row: {
                    "created_at": string,"created_by": string | null,"from_warehouse_id": string,"id": string,"notes": string | null,"received_at": string | null,"shipped_at": string | null,"status": Database["public"]['Enums']["transfer_status"],"to_warehouse_id": string,"transfer_number": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"from_warehouse_id": string,"id"?: string,"notes"?: string | null,"received_at"?: string | null,"shipped_at"?: string | null,"status"?: Database["public"]['Enums']["transfer_status"],"to_warehouse_id": string,"transfer_number": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"from_warehouse_id"?: string,"id"?: string,"notes"?: string | null,"received_at"?: string | null,"shipped_at"?: string | null,"status"?: Database["public"]['Enums']["transfer_status"],"to_warehouse_id"?: string,"transfer_number"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_transfers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_transfers_from_warehouse_id_fkey"
      columns: ["from_warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_transfers_to_warehouse_id_fkey"
      columns: ["to_warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_transfers_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_items": {
                  Row: {
                    "created_at": string,"description": string,"discount": number,"discount_amount": number,"discount_percent": number,"equipment_id": string | null,"gross": number,"id": string,"invoice_id": string,"net": number,"quantity": number,"sort_order": number,"source_id": string | null,"source_type": string | null,"tax": number,"tax_rate_id": string | null,"tax_rate_percent": number,"total": number,"unit": string,"unit_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description": string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"equipment_id"?: string | null,"gross"?: number,"id"?: string,"invoice_id": string,"net"?: number,"quantity"?: number,"sort_order"?: number,"source_id"?: string | null,"source_type"?: string | null,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit"?: string,"unit_price"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"equipment_id"?: string | null,"gross"?: number,"id"?: string,"invoice_id"?: string,"net"?: number,"quantity"?: number,"sort_order"?: number,"source_id"?: string | null,"source_type"?: string | null,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit"?: string,"unit_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "invoice_items_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "balance_due": number | null,"billing_address": Json | null,"cancellation_reason": string | null,"cancelled_at": string | null,"contact_id": string | null,"created_at": string,"created_by": string | null,"credited_total": number,"currency": string,"customer_id": string,"customer_snapshot": Json | null,"discount_total": number,"division": Database["public"]['Enums']["business_division"],"document_id": string | null,"draft_reference": string,"due_date": string | null,"event_project_id": string | null,"id": string,"internal_notes": string | null,"invoice_number": string | null,"issue_date": string | null,"issued_at": string | null,"issued_by": string | null,"kind": Database["public"]['Enums']["invoice_kind"],"metadata": NonNullable<Json>,"net_total": number,"notes": string | null,"paid_at": string | null,"paid_total": number,"payment_terms": string | null,"rental_order_id": string | null,"status": Database["public"]['Enums']["invoice_status"],"subtotal": number,"tax_total": number,"total": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "balance_due"?: never,"billing_address"?: Json | null,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"credited_total"?: number,"currency"?: string,"customer_id": string,"customer_snapshot"?: Json | null,"discount_total"?: number,"division": Database["public"]['Enums']["business_division"],"document_id"?: string | null,"draft_reference"?: string,"due_date"?: string | null,"event_project_id"?: string | null,"id"?: string,"internal_notes"?: string | null,"invoice_number"?: string | null,"issue_date"?: string | null,"issued_at"?: string | null,"issued_by"?: string | null,"kind"?: Database["public"]['Enums']["invoice_kind"],"metadata"?: NonNullable<Json>,"net_total"?: number,"notes"?: string | null,"paid_at"?: string | null,"paid_total"?: number,"payment_terms"?: string | null,"rental_order_id"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"],"subtotal"?: number,"tax_total"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "balance_due"?: never,"billing_address"?: Json | null,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"credited_total"?: number,"currency"?: string,"customer_id"?: string,"customer_snapshot"?: Json | null,"discount_total"?: number,"division"?: Database["public"]['Enums']["business_division"],"document_id"?: string | null,"draft_reference"?: string,"due_date"?: string | null,"event_project_id"?: string | null,"id"?: string,"internal_notes"?: string | null,"invoice_number"?: string | null,"issue_date"?: string | null,"issued_at"?: string | null,"issued_by"?: string | null,"kind"?: Database["public"]['Enums']["invoice_kind"],"metadata"?: NonNullable<Json>,"net_total"?: number,"notes"?: string | null,"paid_at"?: string | null,"paid_total"?: number,"payment_terms"?: string | null,"rental_order_id"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"],"subtotal"?: number,"tax_total"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "customer_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_document_fk"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_activities": {
                  Row: {
                    "body": string | null,"created_at": string,"created_by": string | null,"done_at": string | null,"due_at": string | null,"from_status": Database["public"]['Enums']["lead_status"] | null,"id": string,"lead_id": string,"occurred_at": string,"to_status": Database["public"]['Enums']["lead_status"] | null,"type": Database["public"]['Enums']["lead_activity_type"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"due_at"?: string | null,"from_status"?: Database["public"]['Enums']["lead_status"] | null,"id"?: string,"lead_id": string,"occurred_at"?: string,"to_status"?: Database["public"]['Enums']["lead_status"] | null,"type"?: Database["public"]['Enums']["lead_activity_type"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"due_at"?: string | null,"from_status"?: Database["public"]['Enums']["lead_status"] | null,"id"?: string,"lead_id"?: string,"occurred_at"?: string,"to_status"?: Database["public"]['Enums']["lead_status"] | null,"type"?: Database["public"]['Enums']["lead_activity_type"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_activities_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_activities_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_activities_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "closed_at": string | null,"company_name": string | null,"contact_email": string | null,"contact_name": string | null,"contact_phone": string | null,"converted_event_project_id": string | null,"converted_rental_request_id": string | null,"created_at": string,"created_by": string | null,"currency": string,"customer_id": string | null,"description": string | null,"division": Database["public"]['Enums']["business_division"],"estimated_value": number | null,"event_date": string | null,"id": string,"lead_number": string,"lost_reason": string | null,"metadata": NonNullable<Json>,"next_action_at": string | null,"owner_id": string | null,"probability": number | null,"source": Database["public"]['Enums']["lead_source"],"status": Database["public"]['Enums']["lead_status"],"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"company_name"?: string | null,"contact_email"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"converted_event_project_id"?: string | null,"converted_rental_request_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string | null,"description"?: string | null,"division": Database["public"]['Enums']["business_division"],"estimated_value"?: number | null,"event_date"?: string | null,"id"?: string,"lead_number": string,"lost_reason"?: string | null,"metadata"?: NonNullable<Json>,"next_action_at"?: string | null,"owner_id"?: string | null,"probability"?: number | null,"source"?: Database["public"]['Enums']["lead_source"],"status"?: Database["public"]['Enums']["lead_status"],"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"company_name"?: string | null,"contact_email"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"converted_event_project_id"?: string | null,"converted_rental_request_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string | null,"description"?: string | null,"division"?: Database["public"]['Enums']["business_division"],"estimated_value"?: number | null,"event_date"?: string | null,"id"?: string,"lead_number"?: string,"lost_reason"?: string | null,"metadata"?: NonNullable<Json>,"next_action_at"?: string | null,"owner_id"?: string | null,"probability"?: number | null,"source"?: Database["public"]['Enums']["lead_source"],"status"?: Database["public"]['Enums']["lead_status"],"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "email": boolean,"in_app": boolean,"type": Database["public"]['Enums']["notification_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email"?: boolean,"in_app"?: boolean,"type": Database["public"]['Enums']["notification_type"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "email"?: boolean,"in_app"?: boolean,"type"?: Database["public"]['Enums']["notification_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"dedupe_key": string | null,"email_log_id": string | null,"email_requested": boolean,"entity_id": string | null,"entity_type": string | null,"id": string,"is_read": boolean,"read_at": string | null,"recipient_id": string,"title": string,"type": Database["public"]['Enums']["notification_type"],"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"email_log_id"?: string | null,"email_requested"?: boolean,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"is_read"?: boolean,"read_at"?: string | null,"recipient_id": string,"title": string,"type"?: Database["public"]['Enums']["notification_type"],"url"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"email_log_id"?: string | null,"email_requested"?: boolean,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"is_read"?: boolean,"read_at"?: string | null,"recipient_id"?: string,"title"?: string,"type"?: Database["public"]['Enums']["notification_type"],"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"numbering_sequences": {
                  Row: {
                    "kind": string,"next_value": number,"padding": number,"prefix": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": string,"next_value"?: number,"padding"?: number,"prefix": string,"year": number
                  }
                  Update: {
                    "kind"?: string,"next_value"?: number,"padding"?: number,"prefix"?: string,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"payment_allocations": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"id": string,"invoice_id": string | null,"payment_id": string,"supplier_bill_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invoice_id"?: string | null,"payment_id": string,"supplier_bill_id"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invoice_id"?: string | null,"payment_id"?: string,"supplier_bill_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_allocations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_allocations_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_allocations_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_allocations_supplier_bill_id_fkey"
      columns: ["supplier_bill_id"]
isOneToOne: false
      referencedRelation: "supplier_bills"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "account_id": string | null,"allocated_total": number,"amount": number,"created_at": string,"created_by": string | null,"currency": string,"customer_id": string | null,"direction": Database["public"]['Enums']["payment_direction"],"event_project_id": string | null,"id": string,"metadata": NonNullable<Json>,"method": Database["public"]['Enums']["payment_method"],"notes": string | null,"payment_number": string,"provider": string,"provider_reference": string | null,"received_at": string,"recorded_by": string | null,"reference": string | null,"rental_deposit_id": string | null,"rental_order_id": string | null,"status": Database["public"]['Enums']["payment_status"],"supplier_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"allocated_total"?: number,"amount": number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string | null,"direction"?: Database["public"]['Enums']["payment_direction"],"event_project_id"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"method"?: Database["public"]['Enums']["payment_method"],"notes"?: string | null,"payment_number": string,"provider"?: string,"provider_reference"?: string | null,"received_at"?: string,"recorded_by"?: string | null,"reference"?: string | null,"rental_deposit_id"?: string | null,"rental_order_id"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"supplier_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "account_id"?: string | null,"allocated_total"?: number,"amount"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string | null,"direction"?: Database["public"]['Enums']["payment_direction"],"event_project_id"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"method"?: Database["public"]['Enums']["payment_method"],"notes"?: string | null,"payment_number"?: string,"provider"?: string,"provider_reference"?: string | null,"received_at"?: string,"recorded_by"?: string | null,"reference"?: string | null,"rental_deposit_id"?: string | null,"rental_order_id"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"supplier_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_rental_deposit_id_fkey"
      columns: ["rental_deposit_id"]
isOneToOne: false
      referencedRelation: "rental_deposits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "code": string,"created_at": string,"description": string | null,"domain": string | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"description"?: string | null,"domain"?: never,"id"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"description"?: string | null,"domain"?: never,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"job_title": string | null,"last_seen_at": string | null,"locale": string,"phone": string | null,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"email": string,"full_name"?: string,"id": string,"is_active"?: boolean,"job_title"?: string | null,"last_seen_at"?: string | null,"locale"?: string,"phone"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"job_title"?: string | null,"last_seen_at"?: string | null,"locale"?: string,"phone"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"project_cost_allocations": {
                  Row: {
                    "amount": number,"budget_item_id": string | null,"category": string | null,"created_at": string,"created_by": string | null,"currency": string,"description": string | null,"event_project_id": string | null,"id": string,"occurred_at": string,"rental_order_id": string | null,"source_id": string | null,"source_type": Database["public"]['Enums']["cost_source"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"budget_item_id"?: string | null,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"event_project_id"?: string | null,"id"?: string,"occurred_at"?: string,"rental_order_id"?: string | null,"source_id"?: string | null,"source_type": Database["public"]['Enums']["cost_source"],"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"budget_item_id"?: string | null,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"event_project_id"?: string | null,"id"?: string,"occurred_at"?: string,"rental_order_id"?: string | null,"source_id"?: string | null,"source_type"?: Database["public"]['Enums']["cost_source"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_cost_allocations_budget_item_id_fkey"
      columns: ["budget_item_id"]
isOneToOne: false
      referencedRelation: "event_budget_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_cost_allocations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_cost_allocations_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_cost_allocations_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_order_items": {
                  Row: {
                    "budget_item_id": string | null,"category": Database["public"]['Enums']["proposal_item_category"],"created_at": string,"description": string,"discount": number,"discount_amount": number,"discount_percent": number,"gross": number,"id": string,"net": number,"purchase_order_id": string,"quantity": number,"rate_card_id": string | null,"received_quantity": number,"sort_order": number,"tax": number,"tax_rate_id": string | null,"tax_rate_percent": number,"total": number,"unit": string,"unit_cost": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_item_id"?: string | null,"category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description": string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"gross"?: number,"id"?: string,"net"?: number,"purchase_order_id": string,"quantity": number,"rate_card_id"?: string | null,"received_quantity"?: number,"sort_order"?: number,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit"?: string,"unit_cost": number,"updated_at"?: string
                  }
                  Update: {
                    "budget_item_id"?: string | null,"category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description"?: string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"gross"?: number,"id"?: string,"net"?: number,"purchase_order_id"?: string,"quantity"?: number,"rate_card_id"?: string | null,"received_quantity"?: number,"sort_order"?: number,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit"?: string,"unit_cost"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_order_items_budget_item_id_fkey"
      columns: ["budget_item_id"]
isOneToOne: false
      referencedRelation: "event_budget_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
      columns: ["purchase_order_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_order_items_rate_card_id_fkey"
      columns: ["rate_card_id"]
isOneToOne: false
      referencedRelation: "supplier_rate_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_order_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_orders": {
                  Row: {
                    "approved_by": string | null,"cancelled_at": string | null,"confirmed_at": string | null,"created_at": string,"created_by": string | null,"currency": string,"delivery_address": Json | null,"discount_total": number,"document_id": string | null,"event_project_id": string | null,"expected_delivery_at": string | null,"id": string,"internal_notes": string | null,"net_total": number,"notes": string | null,"payment_terms": string | null,"po_number": string,"received_at": string | null,"rental_order_id": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["purchase_order_status"],"subtotal": number,"supplier_id": string,"supplier_requirement_id": string | null,"tax_total": number,"total": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_by"?: string | null,"cancelled_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"delivery_address"?: Json | null,"discount_total"?: number,"document_id"?: string | null,"event_project_id"?: string | null,"expected_delivery_at"?: string | null,"id"?: string,"internal_notes"?: string | null,"net_total"?: number,"notes"?: string | null,"payment_terms"?: string | null,"po_number": string,"received_at"?: string | null,"rental_order_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["purchase_order_status"],"subtotal"?: number,"supplier_id": string,"supplier_requirement_id"?: string | null,"tax_total"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "approved_by"?: string | null,"cancelled_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"delivery_address"?: Json | null,"discount_total"?: number,"document_id"?: string | null,"event_project_id"?: string | null,"expected_delivery_at"?: string | null,"id"?: string,"internal_notes"?: string | null,"net_total"?: number,"notes"?: string | null,"payment_terms"?: string | null,"po_number"?: string,"received_at"?: string | null,"rental_order_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["purchase_order_status"],"subtotal"?: number,"supplier_id"?: string,"supplier_requirement_id"?: string | null,"tax_total"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_orders_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_document_fk"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_supplier_requirement_id_fkey"
      columns: ["supplier_requirement_id"]
isOneToOne: false
      referencedRelation: "event_supplier_requirements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rate_limits": {
                  Row: {
                    "bucket": string,"hits": number,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket": string,"hits"?: number,"window_start": string
                  }
                  Update: {
                    "bucket"?: string,"hits"?: number,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rental_deliveries": {
                  Row: {
                    "address": Json | null,"completed_at": string | null,"contact_name": string | null,"contact_phone": string | null,"created_at": string,"created_by": string | null,"delivery_id": string | null,"id": string,"kind": Database["public"]['Enums']["rental_delivery_kind"],"notes": string | null,"order_id": string,"scheduled_at": string | null,"status": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: Json | null,"completed_at"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivery_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["rental_delivery_kind"],"notes"?: string | null,"order_id": string,"scheduled_at"?: string | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: Json | null,"completed_at"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivery_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["rental_delivery_kind"],"notes"?: string | null,"order_id"?: string,"scheduled_at"?: string | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_deliveries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_deliveries_delivery_fk"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_deliveries_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_deposits": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"currency": string,"id": string,"method": string | null,"notes": string | null,"order_id": string,"payment_id": string | null,"reason": string | null,"received_at": string | null,"refund_payment_id": string | null,"refunded_amount": number,"retained_amount": number,"settled_at": string | null,"status": Database["public"]['Enums']["deposit_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"method"?: string | null,"notes"?: string | null,"order_id": string,"payment_id"?: string | null,"reason"?: string | null,"received_at"?: string | null,"refund_payment_id"?: string | null,"refunded_amount"?: number,"retained_amount"?: number,"settled_at"?: string | null,"status"?: Database["public"]['Enums']["deposit_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"method"?: string | null,"notes"?: string | null,"order_id"?: string,"payment_id"?: string | null,"reason"?: string | null,"received_at"?: string | null,"refund_payment_id"?: string | null,"refunded_amount"?: number,"retained_amount"?: number,"settled_at"?: string | null,"status"?: Database["public"]['Enums']["deposit_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_deposits_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_deposits_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_deposits_payment_fk"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_deposits_refund_fk"
      columns: ["refund_payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_deposits_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_incidents": {
                  Row: {
                    "charge_amount": number,"charge_to_customer": boolean,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"inspection_id": string | null,"invoiced": boolean,"occurred_at": string,"order_id": string,"order_item_id": string | null,"quantity": number | null,"resolution": string | null,"resolved_at": string | null,"severity": Database["public"]['Enums']["incident_severity"],"title": string,"type": Database["public"]['Enums']["rental_incident_type"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "charge_amount"?: number,"charge_to_customer"?: boolean,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"inspection_id"?: string | null,"invoiced"?: boolean,"occurred_at"?: string,"order_id": string,"order_item_id"?: string | null,"quantity"?: number | null,"resolution"?: string | null,"resolved_at"?: string | null,"severity"?: Database["public"]['Enums']["incident_severity"],"title": string,"type": Database["public"]['Enums']["rental_incident_type"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "charge_amount"?: number,"charge_to_customer"?: boolean,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"inspection_id"?: string | null,"invoiced"?: boolean,"occurred_at"?: string,"order_id"?: string,"order_item_id"?: string | null,"quantity"?: number | null,"resolution"?: string | null,"resolved_at"?: string | null,"severity"?: Database["public"]['Enums']["incident_severity"],"title"?: string,"type"?: Database["public"]['Enums']["rental_incident_type"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_incidents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_incidents_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "equipment_inspections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_incidents_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_incidents_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "rental_order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_incidents_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_order_items": {
                  Row: {
                    "created_at": string,"daily_rate": number | null,"days": number,"description": string,"discount": number,"discount_amount": number,"discount_percent": number,"dispatched_quantity": number,"equipment_id": string | null,"gross": number,"id": string,"net": number,"notes": string | null,"order_id": string,"quantity": number,"quotation_item_id": string | null,"reserved_quantity": number,"returned_quantity": number,"sort_order": number,"tax": number,"tax_rate_id": string | null,"tax_rate_percent": number,"total": number,"unit_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"daily_rate"?: number | null,"days"?: number,"description": string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"dispatched_quantity"?: number,"equipment_id"?: string | null,"gross"?: number,"id"?: string,"net"?: number,"notes"?: string | null,"order_id": string,"quantity": number,"quotation_item_id"?: string | null,"reserved_quantity"?: number,"returned_quantity"?: number,"sort_order"?: number,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit_price"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"daily_rate"?: number | null,"days"?: number,"description"?: string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"dispatched_quantity"?: number,"equipment_id"?: string | null,"gross"?: number,"id"?: string,"net"?: number,"notes"?: string | null,"order_id"?: string,"quantity"?: number,"quotation_item_id"?: string | null,"reserved_quantity"?: number,"returned_quantity"?: number,"sort_order"?: number,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_order_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_order_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "rental_order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_order_items_quotation_item_id_fkey"
      columns: ["quotation_item_id"]
isOneToOne: false
      referencedRelation: "rental_quotation_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_order_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_orders": {
                  Row: {
                    "activated_at": string | null,"cancellation_reason": string | null,"cancelled_at": string | null,"completed_at": string | null,"confirmed_at": string | null,"confirmed_by": string | null,"contact_id": string | null,"created_at": string,"created_by": string | null,"currency": string,"customer_id": string,"delivery_address": Json | null,"delivery_required": boolean,"deposit_required": number,"deposit_status": Database["public"]['Enums']["deposit_status"],"discount_total": number,"dispatched_at": string | null,"ends_at": string,"final_invoice_id": string | null,"id": string,"internal_notes": string | null,"metadata": NonNullable<Json>,"net_total": number,"notes": string | null,"order_number": string,"owner_id": string | null,"payment_terms": string | null,"pick_list_document_id": string | null,"quotation_id": string | null,"request_id": string | null,"return_due_at": string | null,"returned_at": string | null,"starts_at": string,"status": Database["public"]['Enums']["rental_order_status"],"subtotal": number,"tax_total": number,"terms_and_conditions": string | null,"total": number,"updated_at": string,"updated_by": string | null,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_at"?: string | null,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"completed_at"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id": string,"delivery_address"?: Json | null,"delivery_required"?: boolean,"deposit_required"?: number,"deposit_status"?: Database["public"]['Enums']["deposit_status"],"discount_total"?: number,"dispatched_at"?: string | null,"ends_at": string,"final_invoice_id"?: string | null,"id"?: string,"internal_notes"?: string | null,"metadata"?: NonNullable<Json>,"net_total"?: number,"notes"?: string | null,"order_number": string,"owner_id"?: string | null,"payment_terms"?: string | null,"pick_list_document_id"?: string | null,"quotation_id"?: string | null,"request_id"?: string | null,"return_due_at"?: string | null,"returned_at"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["rental_order_status"],"subtotal"?: number,"tax_total"?: number,"terms_and_conditions"?: string | null,"total"?: number,"updated_at"?: string,"updated_by"?: string | null,"warehouse_id": string
                  }
                  Update: {
                    "activated_at"?: string | null,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"completed_at"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string,"delivery_address"?: Json | null,"delivery_required"?: boolean,"deposit_required"?: number,"deposit_status"?: Database["public"]['Enums']["deposit_status"],"discount_total"?: number,"dispatched_at"?: string | null,"ends_at"?: string,"final_invoice_id"?: string | null,"id"?: string,"internal_notes"?: string | null,"metadata"?: NonNullable<Json>,"net_total"?: number,"notes"?: string | null,"order_number"?: string,"owner_id"?: string | null,"payment_terms"?: string | null,"pick_list_document_id"?: string | null,"quotation_id"?: string | null,"request_id"?: string | null,"return_due_at"?: string | null,"returned_at"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["rental_order_status"],"subtotal"?: number,"tax_total"?: number,"terms_and_conditions"?: string | null,"total"?: number,"updated_at"?: string,"updated_by"?: string | null,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_orders_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "customer_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_final_invoice_fk"
      columns: ["final_invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_pick_list_document_fk"
      columns: ["pick_list_document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: false
      referencedRelation: "rental_quotations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "rental_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_orders_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_quotation_items": {
                  Row: {
                    "created_at": string,"daily_rate": number | null,"days": number,"description": string,"discount": number,"discount_amount": number,"discount_percent": number,"equipment_id": string | null,"gross": number,"id": string,"is_optional": boolean,"net": number,"notes": string | null,"quantity": number,"quotation_id": string,"sort_order": number,"tax": number,"tax_rate_id": string | null,"tax_rate_percent": number,"total": number,"unit_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"daily_rate"?: number | null,"days"?: number,"description": string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"equipment_id"?: string | null,"gross"?: number,"id"?: string,"is_optional"?: boolean,"net"?: number,"notes"?: string | null,"quantity": number,"quotation_id": string,"sort_order"?: number,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit_price"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"daily_rate"?: number | null,"days"?: number,"description"?: string,"discount"?: number,"discount_amount"?: number,"discount_percent"?: number,"equipment_id"?: string | null,"gross"?: number,"id"?: string,"is_optional"?: boolean,"net"?: number,"notes"?: string | null,"quantity"?: number,"quotation_id"?: string,"sort_order"?: number,"tax"?: number,"tax_rate_id"?: string | null,"tax_rate_percent"?: number,"total"?: number,"unit_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_quotation_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotation_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "rental_quotation_items_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: false
      referencedRelation: "rental_quotations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotation_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_quotations": {
                  Row: {
                    "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,"acceptance_recorded_by": string | null,"accepted_at": string | null,"accepted_by_name": string | null,"contact_id": string | null,"converted_order_id": string | null,"created_at": string,"created_by": string | null,"currency": string,"customer_id": string,"delivery_address": Json | null,"delivery_required": boolean,"deposit_amount": number,"discount_total": number,"document_id": string | null,"ends_at": string,"id": string,"internal_notes": string | null,"net_total": number,"notes": string | null,"payment_terms": string | null,"quotation_number": string,"rejected_at": string | null,"rejection_reason": string | null,"request_id": string | null,"sent_at": string | null,"sent_to_email": string | null,"starts_at": string,"status": Database["public"]['Enums']["quotation_status"],"subtotal": number,"supersedes_id": string | null,"tax_total": number,"terms_and_conditions": string | null,"total": number,"updated_at": string,"updated_by": string | null,"valid_until": string | null,"version": number,"warehouse_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "acceptance_method"?: Database["public"]['Enums']["acceptance_method"] | null,"acceptance_recorded_by"?: string | null,"accepted_at"?: string | null,"accepted_by_name"?: string | null,"contact_id"?: string | null,"converted_order_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id": string,"delivery_address"?: Json | null,"delivery_required"?: boolean,"deposit_amount"?: number,"discount_total"?: number,"document_id"?: string | null,"ends_at": string,"id"?: string,"internal_notes"?: string | null,"net_total"?: number,"notes"?: string | null,"payment_terms"?: string | null,"quotation_number": string,"rejected_at"?: string | null,"rejection_reason"?: string | null,"request_id"?: string | null,"sent_at"?: string | null,"sent_to_email"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["quotation_status"],"subtotal"?: number,"supersedes_id"?: string | null,"tax_total"?: number,"terms_and_conditions"?: string | null,"total"?: number,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null,"version"?: number,"warehouse_id"?: string | null
                  }
                  Update: {
                    "acceptance_method"?: Database["public"]['Enums']["acceptance_method"] | null,"acceptance_recorded_by"?: string | null,"accepted_at"?: string | null,"accepted_by_name"?: string | null,"contact_id"?: string | null,"converted_order_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string,"delivery_address"?: Json | null,"delivery_required"?: boolean,"deposit_amount"?: number,"discount_total"?: number,"document_id"?: string | null,"ends_at"?: string,"id"?: string,"internal_notes"?: string | null,"net_total"?: number,"notes"?: string | null,"payment_terms"?: string | null,"quotation_number"?: string,"rejected_at"?: string | null,"rejection_reason"?: string | null,"request_id"?: string | null,"sent_at"?: string | null,"sent_to_email"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["quotation_status"],"subtotal"?: number,"supersedes_id"?: string | null,"tax_total"?: number,"terms_and_conditions"?: string | null,"total"?: number,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null,"version"?: number,"warehouse_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_quotations_acceptance_recorded_by_fkey"
      columns: ["acceptance_recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotations_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "customer_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotations_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotations_document_fk"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotations_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "rental_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotations_supersedes_id_fkey"
      columns: ["supersedes_id"]
isOneToOne: false
      referencedRelation: "rental_quotations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotations_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_quotations_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_request_items": {
                  Row: {
                    "availability_ok": boolean | null,"days": number,"equipment_id": string,"id": string,"line_total": number,"notes": string | null,"quantity": number,"request_id": string,"sort_order": number,"unit_period_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "availability_ok"?: boolean | null,"days"?: number,"equipment_id": string,"id"?: string,"line_total"?: number,"notes"?: string | null,"quantity": number,"request_id": string,"sort_order"?: number,"unit_period_price"?: number
                  }
                  Update: {
                    "availability_ok"?: boolean | null,"days"?: number,"equipment_id"?: string,"id"?: string,"line_total"?: number,"notes"?: string | null,"quantity"?: number,"request_id"?: string,"sort_order"?: number,"unit_period_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_request_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_request_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_stock_summary"
      referencedColumns: ["equipment_id"]
    },{
      foreignKeyName: "rental_request_items_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "rental_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_requests": {
                  Row: {
                    "assigned_to": string | null,"company_name": string | null,"contact_email": string | null,"contact_name": string,"contact_phone": string | null,"converted_order_id": string | null,"converted_quotation_id": string | null,"created_at": string,"created_by": string | null,"currency": string,"customer_id": string | null,"customer_type": Database["public"]['Enums']["customer_type"] | null,"declined_reason": string | null,"delivery_address": Json | null,"delivery_required": boolean,"ends_at": string,"estimated_subtotal": number,"estimated_total": number,"event_type": string | null,"id": string,"idempotency_key": string | null,"internal_notes": string | null,"ip_address": string | null,"kind": Database["public"]['Enums']["rental_request_kind"],"lead_id": string | null,"metadata": NonNullable<Json>,"notes": string | null,"request_number": string,"source": Database["public"]['Enums']["request_source"],"starts_at": string,"status": Database["public"]['Enums']["rental_request_status"],"updated_at": string,"updated_by": string | null,"user_agent": string | null,"venue_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"company_name"?: string | null,"contact_email"?: string | null,"contact_name": string,"contact_phone"?: string | null,"converted_order_id"?: string | null,"converted_quotation_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string | null,"customer_type"?: Database["public"]['Enums']["customer_type"] | null,"declined_reason"?: string | null,"delivery_address"?: Json | null,"delivery_required"?: boolean,"ends_at": string,"estimated_subtotal"?: number,"estimated_total"?: number,"event_type"?: string | null,"id"?: string,"idempotency_key"?: string | null,"internal_notes"?: string | null,"ip_address"?: string | null,"kind"?: Database["public"]['Enums']["rental_request_kind"],"lead_id"?: string | null,"metadata"?: NonNullable<Json>,"notes"?: string | null,"request_number": string,"source"?: Database["public"]['Enums']["request_source"],"starts_at": string,"status"?: Database["public"]['Enums']["rental_request_status"],"updated_at"?: string,"updated_by"?: string | null,"user_agent"?: string | null,"venue_name"?: string | null
                  }
                  Update: {
                    "assigned_to"?: string | null,"company_name"?: string | null,"contact_email"?: string | null,"contact_name"?: string,"contact_phone"?: string | null,"converted_order_id"?: string | null,"converted_quotation_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string | null,"customer_type"?: Database["public"]['Enums']["customer_type"] | null,"declined_reason"?: string | null,"delivery_address"?: Json | null,"delivery_required"?: boolean,"ends_at"?: string,"estimated_subtotal"?: number,"estimated_total"?: number,"event_type"?: string | null,"id"?: string,"idempotency_key"?: string | null,"internal_notes"?: string | null,"ip_address"?: string | null,"kind"?: Database["public"]['Enums']["rental_request_kind"],"lead_id"?: string | null,"metadata"?: NonNullable<Json>,"notes"?: string | null,"request_number"?: string,"source"?: Database["public"]['Enums']["request_source"],"starts_at"?: string,"status"?: Database["public"]['Enums']["rental_request_status"],"updated_at"?: string,"updated_by"?: string | null,"user_agent"?: string | null,"venue_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_requests_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_requests_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_requests_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_requests_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_requests_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rental_returns": {
                  Row: {
                    "created_at": string,"created_by": string | null,"damage_charges": number,"equipment_return_id": string | null,"id": string,"late_days": number,"late_fee": number,"missing_charges": number,"notes": string | null,"order_id": string,"received_at": string | null,"scheduled_at": string | null,"status": Database["public"]['Enums']["rental_return_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"damage_charges"?: number,"equipment_return_id"?: string | null,"id"?: string,"late_days"?: number,"late_fee"?: number,"missing_charges"?: number,"notes"?: string | null,"order_id": string,"received_at"?: string | null,"scheduled_at"?: string | null,"status"?: Database["public"]['Enums']["rental_return_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"damage_charges"?: number,"equipment_return_id"?: string | null,"id"?: string,"late_days"?: number,"late_fee"?: number,"missing_charges"?: number,"notes"?: string | null,"order_id"?: string,"received_at"?: string | null,"scheduled_at"?: string | null,"status"?: Database["public"]['Enums']["rental_return_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "rental_returns_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_returns_equipment_return_id_fkey"
      columns: ["equipment_return_id"]
isOneToOne: false
      referencedRelation: "equipment_returns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_returns_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rental_returns_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_id": string,"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_id": string,"role_id": string
                  }
                  Update: {
                    "permission_id"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_id_fkey"
      columns: ["permission_id"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "code": string,"created_at": string,"description": string | null,"id": string,"is_system": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_system"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_system"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "description": string | null,"is_public": boolean,"key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"is_public"?: boolean,"key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "description"?: string | null,"is_public"?: boolean,"key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"skills": {
                  Row: {
                    "category": string | null,"code": string,"created_at": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"code": string,"created_at"?: string,"name": string
                  }
                  Update: {
                    "category"?: string | null,"code"?: string,"created_at"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff_assignments": {
                  Row: {
                    "actual_cost": number,"confirmed_at": string | null,"created_at": string,"created_by": string | null,"event_project_id": string | null,"id": string,"notes": string | null,"period": unknown,"planned_cost": number,"rate_amount": number | null,"rate_kind": Database["public"]['Enums']["rate_kind"] | null,"rental_order_id": string | null,"role_title": string,"staff_id": string,"staff_requirement_id": string | null,"staff_type": Database["public"]['Enums']["staff_type"],"status": Database["public"]['Enums']["assignment_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_cost"?: number,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"event_project_id"?: string | null,"id"?: string,"notes"?: string | null,"period": unknown,"planned_cost"?: number,"rate_amount"?: number | null,"rate_kind"?: Database["public"]['Enums']["rate_kind"] | null,"rental_order_id"?: string | null,"role_title": string,"staff_id": string,"staff_requirement_id"?: string | null,"staff_type": Database["public"]['Enums']["staff_type"],"status"?: Database["public"]['Enums']["assignment_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "actual_cost"?: number,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"event_project_id"?: string | null,"id"?: string,"notes"?: string | null,"period"?: unknown,"planned_cost"?: number,"rate_amount"?: number | null,"rate_kind"?: Database["public"]['Enums']["rate_kind"] | null,"rental_order_id"?: string | null,"role_title"?: string,"staff_id"?: string,"staff_requirement_id"?: string | null,"staff_type"?: Database["public"]['Enums']["staff_type"],"status"?: Database["public"]['Enums']["assignment_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_assignments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_assignments_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_assignments_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_assignments_staff_requirement_id_fkey"
      columns: ["staff_requirement_id"]
isOneToOne: false
      referencedRelation: "event_staff_requirements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_assignments_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_availability": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"kind": Database["public"]['Enums']["availability_kind"],"notes": string | null,"period": unknown,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["availability_kind"],"notes"?: string | null,"period": unknown,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["availability_kind"],"notes"?: string | null,"period"?: unknown,"staff_id"?: string,"staff_type"?: Database["public"]['Enums']["staff_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_availability_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_rates": {
                  Row: {
                    "amount": number,"created_at": string,"currency": string,"id": string,"is_active": boolean,"rate_kind": Database["public"]['Enums']["rate_kind"],"role_title": string | null,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"],"updated_at": string,"valid_from": string,"valid_to": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"currency"?: string,"id"?: string,"is_active"?: boolean,"rate_kind"?: Database["public"]['Enums']["rate_kind"],"role_title"?: string | null,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"],"updated_at"?: string,"valid_from"?: string,"valid_to"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"currency"?: string,"id"?: string,"is_active"?: boolean,"rate_kind"?: Database["public"]['Enums']["rate_kind"],"role_title"?: string | null,"staff_id"?: string,"staff_type"?: Database["public"]['Enums']["staff_type"],"updated_at"?: string,"valid_from"?: string,"valid_to"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"staff_skills": {
                  Row: {
                    "certified": boolean,"level": number,"notes": string | null,"skill_code": string,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "certified"?: boolean,"level"?: number,"notes"?: string | null,"skill_code": string,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"]
                  }
                  Update: {
                    "certified"?: boolean,"level"?: number,"notes"?: string | null,"skill_code"?: string,"staff_id"?: string,"staff_type"?: Database["public"]['Enums']["staff_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_skills_skill_code_fkey"
      columns: ["skill_code"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["code"]
    }
                  ]
                },"staff_timesheets": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"assignment_id": string | null,"cost": number,"created_at": string,"created_by": string | null,"description": string | null,"event_project_id": string | null,"hours": number,"id": string,"rate_amount": number,"rejection_reason": string | null,"rental_order_id": string | null,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"],"status": Database["public"]['Enums']["timesheet_status"],"submitted_at": string | null,"updated_at": string,"updated_by": string | null,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"assignment_id"?: string | null,"cost"?: number,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"event_project_id"?: string | null,"hours": number,"id"?: string,"rate_amount"?: number,"rejection_reason"?: string | null,"rental_order_id"?: string | null,"staff_id": string,"staff_type": Database["public"]['Enums']["staff_type"],"status"?: Database["public"]['Enums']["timesheet_status"],"submitted_at"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_date": string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"assignment_id"?: string | null,"cost"?: number,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"event_project_id"?: string | null,"hours"?: number,"id"?: string,"rate_amount"?: number,"rejection_reason"?: string | null,"rental_order_id"?: string | null,"staff_id"?: string,"staff_type"?: Database["public"]['Enums']["staff_type"],"status"?: Database["public"]['Enums']["timesheet_status"],"submitted_at"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_timesheets_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_timesheets_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: false
      referencedRelation: "staff_assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_timesheets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_timesheets_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_timesheets_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_timesheets_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_bills": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"bill_date": string,"bill_number": string,"category": string | null,"created_at": string,"created_by": string | null,"currency": string,"description": string | null,"due_date": string | null,"event_project_id": string | null,"id": string,"net_total": number,"notes": string | null,"paid_total": number,"purchase_order_id": string | null,"rental_order_id": string | null,"status": Database["public"]['Enums']["supplier_bill_status"],"storage_path": string | null,"supplier_id": string,"tax_total": number,"total": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"bill_date"?: string,"bill_number": string,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"due_date"?: string | null,"event_project_id"?: string | null,"id"?: string,"net_total"?: number,"notes"?: string | null,"paid_total"?: number,"purchase_order_id"?: string | null,"rental_order_id"?: string | null,"status"?: Database["public"]['Enums']["supplier_bill_status"],"storage_path"?: string | null,"supplier_id": string,"tax_total"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"bill_date"?: string,"bill_number"?: string,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"due_date"?: string | null,"event_project_id"?: string | null,"id"?: string,"net_total"?: number,"notes"?: string | null,"paid_total"?: number,"purchase_order_id"?: string | null,"rental_order_id"?: string | null,"status"?: Database["public"]['Enums']["supplier_bill_status"],"storage_path"?: string | null,"supplier_id"?: string,"tax_total"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_bills_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_bills_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_bills_event_project_id_fkey"
      columns: ["event_project_id"]
isOneToOne: false
      referencedRelation: "event_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_bills_purchase_order_id_fkey"
      columns: ["purchase_order_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_bills_rental_order_id_fkey"
      columns: ["rental_order_id"]
isOneToOne: false
      referencedRelation: "rental_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_bills_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_bills_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_contacts": {
                  Row: {
                    "created_at": string,"email": string | null,"first_name": string,"id": string,"is_primary": boolean,"job_title": string | null,"last_name": string,"notes": string | null,"phone": string | null,"supplier_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"first_name": string,"id"?: string,"is_primary"?: boolean,"job_title"?: string | null,"last_name"?: string,"notes"?: string | null,"phone"?: string | null,"supplier_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"first_name"?: string,"id"?: string,"is_primary"?: boolean,"job_title"?: string | null,"last_name"?: string,"notes"?: string | null,"phone"?: string | null,"supplier_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_contacts_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_payments": {
                  Row: {
                    "amount": number,"bill_id": string,"created_at": string,"created_by": string | null,"currency": string,"id": string,"method": Database["public"]['Enums']["payment_method"],"notes": string | null,"paid_at": string,"payment_id": string | null,"reference": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"bill_id": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"notes"?: string | null,"paid_at"?: string,"payment_id"?: string | null,"reference"?: string | null
                  }
                  Update: {
                    "amount"?: number,"bill_id"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"notes"?: string | null,"paid_at"?: string,"payment_id"?: string | null,"reference"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_payments_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "supplier_bills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_payments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_payments_payment_fk"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_rate_cards": {
                  Row: {
                    "created_at": string,"currency": string,"id": string,"is_active": boolean,"min_quantity": number | null,"name": string,"notes": string | null,"service_id": string | null,"supplier_id": string,"unit": string,"unit_cost": number,"updated_at": string,"valid_from": string,"valid_to": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency"?: string,"id"?: string,"is_active"?: boolean,"min_quantity"?: number | null,"name": string,"notes"?: string | null,"service_id"?: string | null,"supplier_id": string,"unit"?: string,"unit_cost": number,"updated_at"?: string,"valid_from"?: string,"valid_to"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"id"?: string,"is_active"?: boolean,"min_quantity"?: number | null,"name"?: string,"notes"?: string | null,"service_id"?: string | null,"supplier_id"?: string,"unit"?: string,"unit_cost"?: number,"updated_at"?: string,"valid_from"?: string,"valid_to"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_rate_cards_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "supplier_services"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_rate_cards_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_services": {
                  Row: {
                    "category": Database["public"]['Enums']["proposal_item_category"],"created_at": string,"description": string | null,"id": string,"is_active": boolean,"name": string,"supplier_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"supplier_id": string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["proposal_item_category"],"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"supplier_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_services_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "address": Json | null,"category": string | null,"created_at": string,"created_by": string | null,"currency": string,"email": string | null,"id": string,"is_active": boolean,"is_preferred": boolean,"legal_name": string | null,"metadata": NonNullable<Json>,"name": string,"notes": string | null,"payment_terms_days": number,"phone": string | null,"rating": number | null,"supplier_number": string,"tags": (string)[],"tax_id": string | null,"updated_at": string,"updated_by": string | null,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: Json | null,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"email"?: string | null,"id"?: string,"is_active"?: boolean,"is_preferred"?: boolean,"legal_name"?: string | null,"metadata"?: NonNullable<Json>,"name": string,"notes"?: string | null,"payment_terms_days"?: number,"phone"?: string | null,"rating"?: number | null,"supplier_number": string,"tags"?: (string)[],"tax_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"website"?: string | null
                  }
                  Update: {
                    "address"?: Json | null,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"email"?: string | null,"id"?: string,"is_active"?: boolean,"is_preferred"?: boolean,"legal_name"?: string | null,"metadata"?: NonNullable<Json>,"name"?: string,"notes"?: string | null,"payment_terms_days"?: number,"phone"?: string | null,"rating"?: number | null,"supplier_number"?: string,"tags"?: (string)[],"tax_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "suppliers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suppliers_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tax_rates": {
                  Row: {
                    "code": string,"country": string,"created_at": string,"id": string,"is_active": boolean,"is_default": boolean,"name": string,"rate_percent": number,"updated_at": string,"valid_from": string,"valid_to": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"country"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"name": string,"rate_percent": number,"updated_at"?: string,"valid_from"?: string,"valid_to"?: string | null
                  }
                  Update: {
                    "code"?: string,"country"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"name"?: string,"rate_percent"?: number,"updated_at"?: string,"valid_from"?: string,"valid_to"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"user_activity_logs": {
                  Row: {
                    "action": string,"created_at": string,"entity_id": string | null,"entity_type": string | null,"id": number,"ip_address": string | null,"metadata": NonNullable<Json>,"request_id": string | null,"user_agent": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: never,"ip_address"?: string | null,"metadata"?: NonNullable<Json>,"request_id"?: string | null,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: never,"ip_address"?: string | null,"metadata"?: NonNullable<Json>,"request_id"?: string | null,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_activity_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "granted_at": string,"granted_by": string | null,"role_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"granted_by"?: string | null,"role_id": string,"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"granted_by"?: string | null,"role_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicles": {
                  Row: {
                    "capacity_kg": number | null,"capacity_m3": number | null,"code": string,"created_at": string,"created_by": string | null,"id": string,"inspection_until": string | null,"insurance_until": string | null,"is_active": boolean,"name": string,"notes": string | null,"odometer_km": number | null,"plate_number": string,"status": Database["public"]['Enums']["vehicle_status"],"updated_at": string,"updated_by": string | null,"vehicle_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity_kg"?: number | null,"capacity_m3"?: number | null,"code": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"inspection_until"?: string | null,"insurance_until"?: string | null,"is_active"?: boolean,"name": string,"notes"?: string | null,"odometer_km"?: number | null,"plate_number": string,"status"?: Database["public"]['Enums']["vehicle_status"],"updated_at"?: string,"updated_by"?: string | null,"vehicle_type"?: string
                  }
                  Update: {
                    "capacity_kg"?: number | null,"capacity_m3"?: number | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"inspection_until"?: string | null,"insurance_until"?: string | null,"is_active"?: boolean,"name"?: string,"notes"?: string | null,"odometer_km"?: number | null,"plate_number"?: string,"status"?: Database["public"]['Enums']["vehicle_status"],"updated_at"?: string,"updated_by"?: string | null,"vehicle_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicles_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"warehouse_locations": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"is_active": boolean,"kind": string,"name": string | null,"parent_id": string | null,"updated_at": string,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"kind"?: string,"name"?: string | null,"parent_id"?: string | null,"updated_at"?: string,"warehouse_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"kind"?: string,"name"?: string | null,"parent_id"?: string | null,"updated_at"?: string,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "warehouse_locations_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "warehouse_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warehouse_locations_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"warehouses": {
                  Row: {
                    "address_line1": string | null,"address_line2": string | null,"city": string | null,"code": string,"country": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"is_default": boolean,"latitude": number | null,"longitude": number | null,"name": string,"notes": string | null,"phone": string | null,"postal_code": string | null,"region": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string | null,"address_line2"?: string | null,"city"?: string | null,"code": string,"country"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"latitude"?: number | null,"longitude"?: number | null,"name": string,"notes"?: string | null,"phone"?: string | null,"postal_code"?: string | null,"region"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address_line1"?: string | null,"address_line2"?: string | null,"city"?: string | null,"code"?: string,"country"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"latitude"?: number | null,"longitude"?: number | null,"name"?: string,"notes"?: string | null,"phone"?: string | null,"postal_code"?: string | null,"region"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "warehouses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warehouses_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "equipment_stock_summary": {
                  Row: {
                    "category_id": string,"equipment_id": string,"name": string,"quantity_on_hand": number | null,"quantity_total": number | null,"quantity_total_default_warehouse": number | null,"sku": string,"tracking_type": Database["public"]['Enums']["tracking_type"]
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "equipment_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "equipment_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"quotation_items": {
                  Row: {
                    "description": string | null,"id": string | null,"kind": string | null,"net": number | null,"quantity": number | null,"quotation_id": string | null,"sort_order": number | null,"tax": number | null,"total": number | null,"unit_price": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"quotations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string | null,"currency": string | null,"customer_id": string | null,"division": Database["public"]['Enums']["business_division"] | null,"id": string | null,"kind": string | null,"net_total": number | null,"number": string | null,"project_id": string | null,"sent_at": string | null,"source_id": string | null,"status": Database["public"]['Enums']["quotation_status"] | null,"tax_total": number | null,"total": number | null,"valid_until": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"staff_directory": {
                  Row: {
                    "daily_rate": number | null,"display_name": string | null,"email": string | null,"first_name": string | null,"hourly_rate": number | null,"id": string | null,"is_active": boolean | null,"last_name": string | null,"number": string | null,"phone": string | null,"profile_id": string | null,"staff_type": Database["public"]['Enums']["staff_type"] | null,"title": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "activity_feed":
{ Args: { "p_before"?: string,"p_limit"?: number }; Returns: {
              "action": string,"actor_id": string,"actor_name": string,"entity_id": string,"entity_type": string,"occurred_at": string,"source": string,"summary": string
            }[]
                           },
"allocate_payment":
{ Args: { "p_amount": number,"p_invoice_id": string,"p_payment_id": string }; Returns: {
              "amount": number,
"created_at": string,
"created_by": string | null,
"id": string,
"invoice_id": string | null,
"payment_id": string,
"supplier_bill_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payment_allocations"
        isOneToOne: true
        isSetofReturn: false
      } },
"approve_event_budget":
{ Args: { "p_budget_id": string }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"expected_margin_percent": number,
"id": string,
"notes": string | null,
"project_id": string,
"source_version_id": string | null,
"status": Database["public"]['Enums']["budget_status"],
"total_actual_cost": number,
"total_estimated_cost": number,
"total_revenue": number,
"updated_at": string,
"updated_by": string | null,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "event_budgets"
        isOneToOne: true
        isSetofReturn: false
      } },
"approve_event_proposal":
{ Args: { "p_accepted_by_name": string,"p_method"?: Database["public"]['Enums']["acceptance_method"],"p_notes"?: string,"p_project_manager_id"?: string,"p_proposal_id": string }; Returns: {
              "actual_cost": number,
"approved_at": string | null,
"approved_by": string | null,
"approved_proposal_id": string | null,
"approved_version_id": string | null,
"brief_id": string | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"city": string | null,
"closed_at": string | null,
"contact_id": string | null,
"contract_value": number,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"description": string | null,
"dismantle_ends_at": string | null,
"ends_at": string | null,
"estimated_cost": number,
"event_type": Database["public"]['Enums']["event_type"],
"expected_attendees": number | null,
"id": string,
"internal_notes": string | null,
"lead_id": string | null,
"lost_reason": string | null,
"metadata": NonNullable<Json>,
"project_manager_id": string | null,
"project_number": string,
"risk_notes": string | null,
"sales_owner_id": string | null,
"setup_starts_at": string | null,
"starts_at": string | null,
"status": Database["public"]['Enums']["event_project_status"],
"title": string,
"updated_at": string,
"updated_by": string | null,
"venue_address": Json | null,
"venue_name": string | null,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "event_projects"
        isOneToOne: true
        isSetofReturn: false
      } },
"approve_timesheets":
{ Args: { "p_ids": (string)[] }; Returns: number
                           },
"assign_asset_to_reservation":
{ Args: { "p_asset_id": string,"p_reservation_id": string }; Returns: {
              "asset_id": string | null,
"created_at": string,
"created_by": string | null,
"equipment_id": string,
"expires_at": string | null,
"id": string,
"notes": string | null,
"period": unknown,
"quantity": number,
"release_reason": string | null,
"released_at": string | null,
"source_id": string,
"source_line_id": string | null,
"source_type": Database["public"]['Enums']["reservation_source"],
"status": Database["public"]['Enums']["reservation_status"],
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "inventory_reservations"
        isOneToOne: true
        isSetofReturn: false
      } },
"assign_event_brief":
{ Args: { "p_brief_id": string,"p_user_id"?: string }; Returns: {
              "assigned_to": string | null,
"brief_number": string,
"catering_requirements": string | null,
"city": string | null,
"company_name": string | null,
"contact_email": string | null,
"contact_name": string,
"contact_phone": string | null,
"converted_project_id": string | null,
"created_at": string,
"created_by": string | null,
"creative_direction": string | null,
"currency": string,
"customer_id": string | null,
"customer_type": Database["public"]['Enums']["customer_type"] | null,
"declined_reason": string | null,
"duration_hours": number | null,
"entertainment_requirements": string | null,
"estimated_budget": number | null,
"event_date": string | null,
"event_end_date": string | null,
"event_type": Database["public"]['Enums']["event_type"],
"expected_attendees": number | null,
"furniture_requirements": string | null,
"id": string,
"idempotency_key": string | null,
"internal_notes": string | null,
"ip_address": string | null,
"lead_id": string | null,
"led_requirements": string | null,
"lighting_requirements": string | null,
"location_address": Json | null,
"location_name": string | null,
"metadata": NonNullable<Json>,
"notes": string | null,
"objectives": string | null,
"reference_files": NonNullable<Json>,
"sound_requirements": string | null,
"source": Database["public"]['Enums']["request_source"],
"stage_requirements": string | null,
"start_time": string | null,
"status": Database["public"]['Enums']["event_brief_status"],
"technical_requirements": string | null,
"title": string,
"updated_at": string,
"updated_by": string | null,
"user_agent": string | null,
"venue_needed": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "event_briefs"
        isOneToOne: true
        isSetofReturn: false
      } },
"assign_staff":
{ Args: { "p_event_project_id"?: string,"p_notes"?: string,"p_period": unknown,"p_rate_amount"?: number,"p_rate_kind"?: Database["public"]['Enums']["rate_kind"],"p_rental_order_id"?: string,"p_role_title": string,"p_staff_id": string,"p_staff_requirement_id"?: string,"p_staff_type": Database["public"]['Enums']["staff_type"],"p_status"?: Database["public"]['Enums']["assignment_status"] }; Returns: {
              "actual_cost": number,
"confirmed_at": string | null,
"created_at": string,
"created_by": string | null,
"event_project_id": string | null,
"id": string,
"notes": string | null,
"period": unknown,
"planned_cost": number,
"rate_amount": number | null,
"rate_kind": Database["public"]['Enums']["rate_kind"] | null,
"rental_order_id": string | null,
"role_title": string,
"staff_id": string,
"staff_requirement_id": string | null,
"staff_type": Database["public"]['Enums']["staff_type"],
"status": Database["public"]['Enums']["assignment_status"],
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "staff_assignments"
        isOneToOne: true
        isSetofReturn: false
      } },
"availability_calendar":
{ Args: { "p_equipment_id": string,"p_from": string,"p_to": string,"p_warehouse_id": string }; Returns: {
              "available": number,"committed": number,"day": string,"quantity_total": number
            }[]
                           },
"cancel_invoice":
{ Args: { "p_invoice_id": string,"p_reason": string }; Returns: {
              "balance_due": number | null,
"billing_address": Json | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"contact_id": string | null,
"created_at": string,
"created_by": string | null,
"credited_total": number,
"currency": string,
"customer_id": string,
"customer_snapshot": Json | null,
"discount_total": number,
"division": Database["public"]['Enums']["business_division"],
"document_id": string | null,
"draft_reference": string,
"due_date": string | null,
"event_project_id": string | null,
"id": string,
"internal_notes": string | null,
"invoice_number": string | null,
"issue_date": string | null,
"issued_at": string | null,
"issued_by": string | null,
"kind": Database["public"]['Enums']["invoice_kind"],
"metadata": NonNullable<Json>,
"net_total": number,
"notes": string | null,
"paid_at": string | null,
"paid_total": number,
"payment_terms": string | null,
"rental_order_id": string | null,
"status": Database["public"]['Enums']["invoice_status"],
"subtotal": number,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "invoices"
        isOneToOne: true
        isSetofReturn: false
      } },
"cancel_maintenance":
{ Args: { "p_id": string }; Returns: {
              "asset_id": string | null,
"completed_at": string | null,
"cost": number | null,
"created_at": string,
"created_by": string | null,
"description": string | null,
"equipment_id": string,
"id": string,
"kind": Database["public"]['Enums']["maintenance_kind"],
"outcome": string | null,
"performed_by": string | null,
"quantity": number,
"reservation_id": string | null,
"scheduled_period": unknown,
"started_at": string | null,
"status": Database["public"]['Enums']["maintenance_status"],
"supplier_id": string | null,
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_maintenance_records"
        isOneToOne: true
        isSetofReturn: false
      } },
"cancel_payment":
{ Args: { "p_payment_id": string,"p_reason": string }; Returns: {
              "account_id": string | null,
"allocated_total": number,
"amount": number,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string | null,
"direction": Database["public"]['Enums']["payment_direction"],
"event_project_id": string | null,
"id": string,
"metadata": NonNullable<Json>,
"method": Database["public"]['Enums']["payment_method"],
"notes": string | null,
"payment_number": string,
"provider": string,
"provider_reference": string | null,
"received_at": string,
"recorded_by": string | null,
"reference": string | null,
"rental_deposit_id": string | null,
"rental_order_id": string | null,
"status": Database["public"]['Enums']["payment_status"],
"supplier_id": string | null,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"cash_flow":
{ Args: { "p_from": string,"p_granularity"?: string,"p_to": string }; Returns: {
              "inflows": number,"net": number,"outflows": number,"period": string
            }[]
                           },
"check_availability":
{ Args: { "p_equipment_id": string,"p_exclude_source_id"?: string,"p_period": unknown,"p_warehouse_id": string }; Returns: {
              "available": number,"equipment_id": string,"peak_committed": number,"quantity_on_hand": number,"quantity_total": number,"warehouse_id": string
            }[]
                           },
"check_availability_many":
{ Args: { "p_exclude_source_id"?: string,"p_items": Json }; Returns: {
              "available": number,"equipment_id": string,"is_available": boolean,"peak_committed": number,"quantity_total": number,"requested": number,"warehouse_id": string
            }[]
                           },
"checkout_reservation":
{ Args: { "p_asset_id"?: string,"p_checkout_id"?: string,"p_quantity"?: number,"p_reservation_id": string }; Returns: {
              "allocated_at": string,
"allocated_by": string | null,
"asset_id": string | null,
"checked_out_at": string | null,
"checkout_id": string | null,
"created_at": string,
"id": string,
"notes": string | null,
"quantity": number,
"quantity_returned": number,
"reservation_id": string,
"return_id": string | null,
"returned_at": string | null,
"status": Database["public"]['Enums']["allocation_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "inventory_allocations"
        isOneToOne: true
        isSetofReturn: false
      } },
"close_return":
{ Args: { "p_notes"?: string,"p_return_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"id": string,
"notes": string | null,
"received_by": string | null,
"return_number": string,
"returned_at": string,
"returned_by_name": string | null,
"source_id": string,
"source_type": Database["public"]['Enums']["reservation_source"],
"status": Database["public"]['Enums']["return_status"],
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_returns"
        isOneToOne: true
        isSetofReturn: false
      } },
"complete_checkout":
{ Args: { "p_checkout_id": string,"p_notes"?: string,"p_received_by_name"?: string }; Returns: {
              "checked_out_at": string | null,
"checked_out_by": string | null,
"checkout_number": string,
"created_at": string,
"created_by": string | null,
"delivery_id": string | null,
"id": string,
"notes": string | null,
"received_by_name": string | null,
"received_by_signature_path": string | null,
"scheduled_at": string | null,
"source_id": string,
"source_type": Database["public"]['Enums']["reservation_source"],
"status": Database["public"]['Enums']["checkout_status"],
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_checkouts"
        isOneToOne: true
        isSetofReturn: false
      } },
"complete_maintenance":
{ Args: { "p_condition"?: Database["public"]['Enums']["asset_condition"],"p_cost"?: number,"p_id": string,"p_outcome"?: string }; Returns: {
              "asset_id": string | null,
"completed_at": string | null,
"cost": number | null,
"created_at": string,
"created_by": string | null,
"description": string | null,
"equipment_id": string,
"id": string,
"kind": Database["public"]['Enums']["maintenance_kind"],
"outcome": string | null,
"performed_by": string | null,
"quantity": number,
"reservation_id": string | null,
"scheduled_period": unknown,
"started_at": string | null,
"status": Database["public"]['Enums']["maintenance_status"],
"supplier_id": string | null,
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_maintenance_records"
        isOneToOne: true
        isSetofReturn: false
      } },
"confirm_rental_order":
{ Args: { "p_order_id": string }; Returns: {
              "activated_at": string | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"completed_at": string | null,
"confirmed_at": string | null,
"confirmed_by": string | null,
"contact_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_required": number,
"deposit_status": Database["public"]['Enums']["deposit_status"],
"discount_total": number,
"dispatched_at": string | null,
"ends_at": string,
"final_invoice_id": string | null,
"id": string,
"internal_notes": string | null,
"metadata": NonNullable<Json>,
"net_total": number,
"notes": string | null,
"order_number": string,
"owner_id": string | null,
"payment_terms": string | null,
"pick_list_document_id": string | null,
"quotation_id": string | null,
"request_id": string | null,
"return_due_at": string | null,
"returned_at": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["rental_order_status"],
"subtotal": number,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "rental_orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"confirm_reservations":
{ Args: { "p_source_id": string,"p_source_type": Database["public"]['Enums']["reservation_source"] }; Returns: number
                           },
"create_credit_note":
{ Args: { "p_invoice_id": string,"p_items"?: Json,"p_reason": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"credit_note_number": string | null,
"currency": string,
"customer_id": string,
"discount_total": number,
"document_id": string | null,
"id": string,
"invoice_id": string,
"issue_date": string | null,
"issued_at": string | null,
"issued_by": string | null,
"net_total": number,
"reason": string,
"status": Database["public"]['Enums']["credit_note_status"],
"subtotal": number,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "credit_notes"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_event_proposal":
{ Args: { "p_project_id": string,"p_title"?: string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_notes": string | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"current_version_id": string | null,
"customer_id": string,
"id": string,
"internal_notes": string | null,
"notes": string | null,
"payment_terms": string | null,
"project_id": string,
"proposal_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"status": Database["public"]['Enums']["quotation_status"],
"terms_and_conditions": string | null,
"title": string,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "event_proposals"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_invoice_from_event_project":
{ Args: { "p_kind"?: Database["public"]['Enums']["invoice_kind"],"p_percent"?: number,"p_project_id": string }; Returns: {
              "balance_due": number | null,
"billing_address": Json | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"contact_id": string | null,
"created_at": string,
"created_by": string | null,
"credited_total": number,
"currency": string,
"customer_id": string,
"customer_snapshot": Json | null,
"discount_total": number,
"division": Database["public"]['Enums']["business_division"],
"document_id": string | null,
"draft_reference": string,
"due_date": string | null,
"event_project_id": string | null,
"id": string,
"internal_notes": string | null,
"invoice_number": string | null,
"issue_date": string | null,
"issued_at": string | null,
"issued_by": string | null,
"kind": Database["public"]['Enums']["invoice_kind"],
"metadata": NonNullable<Json>,
"net_total": number,
"notes": string | null,
"paid_at": string | null,
"paid_total": number,
"payment_terms": string | null,
"rental_order_id": string | null,
"status": Database["public"]['Enums']["invoice_status"],
"subtotal": number,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "invoices"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_invoice_from_rental_order":
{ Args: { "p_kind"?: Database["public"]['Enums']["invoice_kind"],"p_order_id": string }; Returns: {
              "balance_due": number | null,
"billing_address": Json | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"contact_id": string | null,
"created_at": string,
"created_by": string | null,
"credited_total": number,
"currency": string,
"customer_id": string,
"customer_snapshot": Json | null,
"discount_total": number,
"division": Database["public"]['Enums']["business_division"],
"document_id": string | null,
"draft_reference": string,
"due_date": string | null,
"event_project_id": string | null,
"id": string,
"internal_notes": string | null,
"invoice_number": string | null,
"issue_date": string | null,
"issued_at": string | null,
"issued_by": string | null,
"kind": Database["public"]['Enums']["invoice_kind"],
"metadata": NonNullable<Json>,
"net_total": number,
"notes": string | null,
"paid_at": string | null,
"paid_total": number,
"payment_terms": string | null,
"rental_order_id": string | null,
"status": Database["public"]['Enums']["invoice_status"],
"subtotal": number,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "invoices"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_order_from_quotation":
{ Args: { "p_quotation_id": string }; Returns: {
              "activated_at": string | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"completed_at": string | null,
"confirmed_at": string | null,
"confirmed_by": string | null,
"contact_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_required": number,
"deposit_status": Database["public"]['Enums']["deposit_status"],
"discount_total": number,
"dispatched_at": string | null,
"ends_at": string,
"final_invoice_id": string | null,
"id": string,
"internal_notes": string | null,
"metadata": NonNullable<Json>,
"net_total": number,
"notes": string | null,
"order_number": string,
"owner_id": string | null,
"payment_terms": string | null,
"pick_list_document_id": string | null,
"quotation_id": string | null,
"request_id": string | null,
"return_due_at": string | null,
"returned_at": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["rental_order_status"],
"subtotal": number,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "rental_orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_project_from_brief":
{ Args: { "p_brief_id": string,"p_customer_id"?: string,"p_project_manager_id"?: string,"p_sales_owner_id"?: string }; Returns: {
              "actual_cost": number,
"approved_at": string | null,
"approved_by": string | null,
"approved_proposal_id": string | null,
"approved_version_id": string | null,
"brief_id": string | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"city": string | null,
"closed_at": string | null,
"contact_id": string | null,
"contract_value": number,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"description": string | null,
"dismantle_ends_at": string | null,
"ends_at": string | null,
"estimated_cost": number,
"event_type": Database["public"]['Enums']["event_type"],
"expected_attendees": number | null,
"id": string,
"internal_notes": string | null,
"lead_id": string | null,
"lost_reason": string | null,
"metadata": NonNullable<Json>,
"project_manager_id": string | null,
"project_number": string,
"risk_notes": string | null,
"sales_owner_id": string | null,
"setup_starts_at": string | null,
"starts_at": string | null,
"status": Database["public"]['Enums']["event_project_status"],
"title": string,
"updated_at": string,
"updated_by": string | null,
"venue_address": Json | null,
"venue_name": string | null,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "event_projects"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_purchase_order_from_requirement":
{ Args: { "p_requirement_id": string,"p_supplier_id"?: string }; Returns: {
              "approved_by": string | null,
"cancelled_at": string | null,
"confirmed_at": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"delivery_address": Json | null,
"discount_total": number,
"document_id": string | null,
"event_project_id": string | null,
"expected_delivery_at": string | null,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"po_number": string,
"received_at": string | null,
"rental_order_id": string | null,
"sent_at": string | null,
"status": Database["public"]['Enums']["purchase_order_status"],
"subtotal": number,
"supplier_id": string,
"supplier_requirement_id": string | null,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "purchase_orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_quotation_from_request":
{ Args: { "p_request_id": string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"contact_id": string | null,
"converted_order_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_amount": number,
"discount_total": number,
"document_id": string | null,
"ends_at": string,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"quotation_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"request_id": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["quotation_status"],
"subtotal": number,
"supersedes_id": string | null,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null,
"version": number,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_quotations"
        isOneToOne: true
        isSetofReturn: false
      } },
"dashboard_kpis":
{ Args: { "p_division"?: Database["public"]['Enums']["business_division"],"p_from": string,"p_to": string }; Returns: Json
                           },
"decline_event_brief":
{ Args: { "p_brief_id": string,"p_reason": string }; Returns: {
              "assigned_to": string | null,
"brief_number": string,
"catering_requirements": string | null,
"city": string | null,
"company_name": string | null,
"contact_email": string | null,
"contact_name": string,
"contact_phone": string | null,
"converted_project_id": string | null,
"created_at": string,
"created_by": string | null,
"creative_direction": string | null,
"currency": string,
"customer_id": string | null,
"customer_type": Database["public"]['Enums']["customer_type"] | null,
"declined_reason": string | null,
"duration_hours": number | null,
"entertainment_requirements": string | null,
"estimated_budget": number | null,
"event_date": string | null,
"event_end_date": string | null,
"event_type": Database["public"]['Enums']["event_type"],
"expected_attendees": number | null,
"furniture_requirements": string | null,
"id": string,
"idempotency_key": string | null,
"internal_notes": string | null,
"ip_address": string | null,
"lead_id": string | null,
"led_requirements": string | null,
"lighting_requirements": string | null,
"location_address": Json | null,
"location_name": string | null,
"metadata": NonNullable<Json>,
"notes": string | null,
"objectives": string | null,
"reference_files": NonNullable<Json>,
"sound_requirements": string | null,
"source": Database["public"]['Enums']["request_source"],
"stage_requirements": string | null,
"start_time": string | null,
"status": Database["public"]['Enums']["event_brief_status"],
"technical_requirements": string | null,
"title": string,
"updated_at": string,
"updated_by": string | null,
"user_agent": string | null,
"venue_needed": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "event_briefs"
        isOneToOne: true
        isSetofReturn: false
      } },
"equipment_utilization":
{ Args: { "p_from": string,"p_to": string,"p_warehouse_id"?: string }; Returns: {
              "category_id": string,"committed_unit_days": number,"equipment_id": string,"name": string,"owned_unit_days": number,"quantity_total": number,"sku": string,"utilization_percent": number
            }[]
                           },
"expire_held_reservations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"finalize_rental_return":
{ Args: { "p_return_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"damage_charges": number,
"equipment_return_id": string | null,
"id": string,
"late_days": number,
"late_fee": number,
"missing_charges": number,
"notes": string | null,
"order_id": string,
"received_at": string | null,
"scheduled_at": string | null,
"status": Database["public"]['Enums']["rental_return_status"],
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_returns"
        isOneToOne: true
        isSetofReturn: false
      } },
"identify_request_customer":
{ Args: { "p_customer_id"?: string,"p_request_id": string }; Returns: {
              "assigned_to": string | null,
"company_name": string | null,
"contact_email": string | null,
"contact_name": string,
"contact_phone": string | null,
"converted_order_id": string | null,
"converted_quotation_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string | null,
"customer_type": Database["public"]['Enums']["customer_type"] | null,
"declined_reason": string | null,
"delivery_address": Json | null,
"delivery_required": boolean,
"ends_at": string,
"estimated_subtotal": number,
"estimated_total": number,
"event_type": string | null,
"id": string,
"idempotency_key": string | null,
"internal_notes": string | null,
"ip_address": string | null,
"kind": Database["public"]['Enums']["rental_request_kind"],
"lead_id": string | null,
"metadata": NonNullable<Json>,
"notes": string | null,
"request_number": string,
"source": Database["public"]['Enums']["request_source"],
"starts_at": string,
"status": Database["public"]['Enums']["rental_request_status"],
"updated_at": string,
"updated_by": string | null,
"user_agent": string | null,
"venue_name": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"issue_credit_note":
{ Args: { "p_credit_note_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"credit_note_number": string | null,
"currency": string,
"customer_id": string,
"discount_total": number,
"document_id": string | null,
"id": string,
"invoice_id": string,
"issue_date": string | null,
"issued_at": string | null,
"issued_by": string | null,
"net_total": number,
"reason": string,
"status": Database["public"]['Enums']["credit_note_status"],
"subtotal": number,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "credit_notes"
        isOneToOne: true
        isSetofReturn: false
      } },
"issue_invoice":
{ Args: { "p_invoice_id": string }; Returns: {
              "balance_due": number | null,
"billing_address": Json | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"contact_id": string | null,
"created_at": string,
"created_by": string | null,
"credited_total": number,
"currency": string,
"customer_id": string,
"customer_snapshot": Json | null,
"discount_total": number,
"division": Database["public"]['Enums']["business_division"],
"document_id": string | null,
"draft_reference": string,
"due_date": string | null,
"event_project_id": string | null,
"id": string,
"internal_notes": string | null,
"invoice_number": string | null,
"issue_date": string | null,
"issued_at": string | null,
"issued_by": string | null,
"kind": Database["public"]['Enums']["invoice_kind"],
"metadata": NonNullable<Json>,
"net_total": number,
"notes": string | null,
"paid_at": string | null,
"paid_total": number,
"payment_terms": string | null,
"rental_order_id": string | null,
"status": Database["public"]['Enums']["invoice_status"],
"subtotal": number,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "invoices"
        isOneToOne: true
        isSetofReturn: false
      } },
"my_profile":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"new_proposal_version":
{ Args: { "p_proposal_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"discount_total": number,
"document_id": string | null,
"expected_margin_percent": number,
"expected_profit": number,
"id": string,
"issued_at": string | null,
"net_total": number,
"proposal_id": string,
"status": Database["public"]['Enums']["proposal_version_status"],
"subtotal": number,
"summary": string | null,
"tax_total": number,
"total": number,
"total_cost": number,
"updated_at": string,
"updated_by": string | null,
"version_number": number
            }
                          SetofOptions: {
        from: "*"
        to: "event_proposal_versions"
        isOneToOne: true
        isSetofReturn: false
      } },
"open_checkout":
{ Args: { "p_notes"?: string,"p_scheduled_at"?: string,"p_source_id": string,"p_source_type": Database["public"]['Enums']["reservation_source"],"p_warehouse_id": string }; Returns: {
              "checked_out_at": string | null,
"checked_out_by": string | null,
"checkout_number": string,
"created_at": string,
"created_by": string | null,
"delivery_id": string | null,
"id": string,
"notes": string | null,
"received_by_name": string | null,
"received_by_signature_path": string | null,
"scheduled_at": string | null,
"source_id": string,
"source_type": Database["public"]['Enums']["reservation_source"],
"status": Database["public"]['Enums']["checkout_status"],
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_checkouts"
        isOneToOne: true
        isSetofReturn: false
      } },
"open_rental_return":
{ Args: { "p_notes"?: string,"p_order_id": string,"p_returned_by_name"?: string }; Returns: {
              "created_at": string,
"created_by": string | null,
"damage_charges": number,
"equipment_return_id": string | null,
"id": string,
"late_days": number,
"late_fee": number,
"missing_charges": number,
"notes": string | null,
"order_id": string,
"received_at": string | null,
"scheduled_at": string | null,
"status": Database["public"]['Enums']["rental_return_status"],
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_returns"
        isOneToOne: true
        isSetofReturn: false
      } },
"open_return":
{ Args: { "p_notes"?: string,"p_returned_by_name"?: string,"p_source_id": string,"p_source_type": Database["public"]['Enums']["reservation_source"],"p_warehouse_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"id": string,
"notes": string | null,
"received_by": string | null,
"return_number": string,
"returned_at": string,
"returned_by_name": string | null,
"source_id": string,
"source_type": Database["public"]['Enums']["reservation_source"],
"status": Database["public"]['Enums']["return_status"],
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_returns"
        isOneToOne: true
        isSetofReturn: false
      } },
"payables_aging":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount": number,"bill_count": number,"bucket": string
            }[]
                           },
"plan_delivery":
{ Args: { "p_address"?: Json,"p_contact_name"?: string,"p_contact_phone"?: string,"p_driver_id"?: string,"p_event_project_id"?: string,"p_kind": Database["public"]['Enums']["delivery_kind"],"p_notes"?: string,"p_rental_order_id"?: string,"p_vehicle_id"?: string,"p_window": unknown }; Returns: {
              "address": Json | null,
"arrived_at": string | null,
"checkout_id": string | null,
"completed_at": string | null,
"contact_name": string | null,
"contact_phone": string | null,
"cost": number,
"created_at": string,
"created_by": string | null,
"delivery_number": string,
"departed_at": string | null,
"distance_km": number | null,
"driver_id": string | null,
"event_project_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["delivery_kind"],
"notes": string | null,
"proof_photos": NonNullable<Json>,
"rental_order_id": string | null,
"return_id": string | null,
"scheduled_window": unknown,
"signature_path": string | null,
"status": Database["public"]['Enums']["delivery_status"],
"transfer_id": string | null,
"updated_at": string,
"updated_by": string | null,
"vehicle_id": string | null,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "deliveries"
        isOneToOne: true
        isSetofReturn: false
      } },
"price_rental_line":
{ Args: { "p_currency"?: string,"p_customer_type"?: Database["public"]['Enums']["customer_type"],"p_equipment_id": string,"p_period": unknown,"p_quantity"?: number }; Returns: {
              "adjustment_percent": number,"base_period_price": number,"currency": string,"days": number,"deposit_per_unit": number,"equipment_id": string,"unit_period_price": number
            }[]
                           },
"project_profitability":
{ Args: { "p_project_id": string }; Returns: Json
                           },
"project_profitability_list":
{ Args: { "p_customer_id"?: string,"p_from"?: string,"p_status"?: Database["public"]['Enums']["event_project_status"],"p_to"?: string }; Returns: Json[]
                           },
"rate_limit_hit":
{ Args: { "p_bucket": string,"p_limit": number,"p_window_seconds": number }; Returns: number
                           },
"receivables_aging":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount": number,"bucket": string,"invoice_count": number
            }[]
                           },
"receive_purchase_order":
{ Args: { "p_id": string,"p_lines"?: Json }; Returns: {
              "approved_by": string | null,
"cancelled_at": string | null,
"confirmed_at": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"delivery_address": Json | null,
"discount_total": number,
"document_id": string | null,
"event_project_id": string | null,
"expected_delivery_at": string | null,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"po_number": string,
"received_at": string | null,
"rental_order_id": string | null,
"sent_at": string | null,
"status": Database["public"]['Enums']["purchase_order_status"],
"subtotal": number,
"supplier_id": string,
"supplier_requirement_id": string | null,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "purchase_orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"receive_transfer":
{ Args: { "p_transfer_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"from_warehouse_id": string,
"id": string,
"notes": string | null,
"received_at": string | null,
"shipped_at": string | null,
"status": Database["public"]['Enums']["transfer_status"],
"to_warehouse_id": string,
"transfer_number": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "inventory_transfers"
        isOneToOne: true
        isSetofReturn: false
      } },
"record_inventory_movement":
{ Args: { "p_asset_id"?: string,"p_equipment_id": string,"p_movement_type": Database["public"]['Enums']["movement_type"],"p_occurred_at"?: string,"p_quantity": number,"p_reason"?: string,"p_reference_id"?: string,"p_reference_type"?: string,"p_unit_cost"?: number,"p_warehouse_id": string }; Returns: {
              "asset_id": string | null,
"counterpart_warehouse_id": string | null,
"created_at": string,
"created_by": string | null,
"equipment_id": string,
"id": string,
"movement_type": Database["public"]['Enums']["movement_type"],
"occurred_at": string,
"quantity": number,
"reason": string | null,
"reference_id": string | null,
"reference_type": string | null,
"unit_cost": number | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "inventory_movements"
        isOneToOne: true
        isSetofReturn: false
      } },
"record_payment":
{ Args: { "p_payload": Json }; Returns: {
              "account_id": string | null,
"allocated_total": number,
"amount": number,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string | null,
"direction": Database["public"]['Enums']["payment_direction"],
"event_project_id": string | null,
"id": string,
"metadata": NonNullable<Json>,
"method": Database["public"]['Enums']["payment_method"],
"notes": string | null,
"payment_number": string,
"provider": string,
"provider_reference": string | null,
"received_at": string,
"recorded_by": string | null,
"reference": string | null,
"rental_deposit_id": string | null,
"rental_order_id": string | null,
"status": Database["public"]['Enums']["payment_status"],
"supplier_id": string | null,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"record_quotation_acceptance":
{ Args: { "p_accepted_by_name": string,"p_method"?: Database["public"]['Enums']["acceptance_method"],"p_notes"?: string,"p_quotation_id": string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"contact_id": string | null,
"converted_order_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_amount": number,
"discount_total": number,
"document_id": string | null,
"ends_at": string,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"quotation_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"request_id": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["quotation_status"],
"subtotal": number,
"supersedes_id": string | null,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null,
"version": number,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_quotations"
        isOneToOne: true
        isSetofReturn: false
      } },
"register_document":
{ Args: { "p_checksum"?: string,"p_customer_id"?: string,"p_entity_id": string,"p_entity_type": string,"p_kind": Database["public"]['Enums']["document_kind"],"p_metadata"?: Json,"p_mime"?: string,"p_number"?: string,"p_size"?: number,"p_storage_path": string,"p_title": string }; Returns: {
              "checksum": string | null,
"created_at": string,
"current_version": number,
"customer_id": string | null,
"entity_id": string | null,
"entity_type": string | null,
"generated_by": string | null,
"id": string,
"is_confidential": boolean,
"kind": Database["public"]['Enums']["document_kind"],
"metadata": NonNullable<Json>,
"mime_type": string,
"number": string | null,
"size_bytes": number | null,
"storage_bucket": string,
"storage_path": string,
"template_id": string | null,
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "documents"
        isOneToOne: true
        isSetofReturn: false
      } },
"reject_event_proposal":
{ Args: { "p_proposal_id": string,"p_reason"?: string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_notes": string | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"current_version_id": string | null,
"customer_id": string,
"id": string,
"internal_notes": string | null,
"notes": string | null,
"payment_terms": string | null,
"project_id": string,
"proposal_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"status": Database["public"]['Enums']["quotation_status"],
"terms_and_conditions": string | null,
"title": string,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "event_proposals"
        isOneToOne: true
        isSetofReturn: false
      } },
"reject_quotation":
{ Args: { "p_quotation_id": string,"p_reason"?: string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"contact_id": string | null,
"converted_order_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_amount": number,
"discount_total": number,
"document_id": string | null,
"ends_at": string,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"quotation_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"request_id": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["quotation_status"],
"subtotal": number,
"supersedes_id": string | null,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null,
"version": number,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_quotations"
        isOneToOne: true
        isSetofReturn: false
      } },
"release_reservation":
{ Args: { "p_reason"?: string,"p_reservation_id": string }; Returns: {
              "asset_id": string | null,
"created_at": string,
"created_by": string | null,
"equipment_id": string,
"expires_at": string | null,
"id": string,
"notes": string | null,
"period": unknown,
"quantity": number,
"release_reason": string | null,
"released_at": string | null,
"source_id": string,
"source_line_id": string | null,
"source_type": Database["public"]['Enums']["reservation_source"],
"status": Database["public"]['Enums']["reservation_status"],
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "inventory_reservations"
        isOneToOne: true
        isSetofReturn: false
      } },
"release_reservations":
{ Args: { "p_reason"?: string,"p_source_id": string,"p_source_type": Database["public"]['Enums']["reservation_source"] }; Returns: number
                           },
"rental_assignable_users":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"full_name": string,"id": string
            }[]
                           },
"rental_order_profitability":
{ Args: { "p_order_id": string }; Returns: Json
                           },
"rental_order_profitability_list":
{ Args: { "p_customer_id"?: string,"p_from"?: string,"p_status"?: Database["public"]['Enums']["rental_order_status"],"p_to"?: string }; Returns: Json[]
                           },
"rental_pick_list":
{ Args: { "p_order_id": string }; Returns: Json
                           },
"reprice_quotation":
{ Args: { "p_quotation_id": string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"contact_id": string | null,
"converted_order_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_amount": number,
"discount_total": number,
"document_id": string | null,
"ends_at": string,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"quotation_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"request_id": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["quotation_status"],
"subtotal": number,
"supersedes_id": string | null,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null,
"version": number,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_quotations"
        isOneToOne: true
        isSetofReturn: false
      } },
"reserve_inventory":
{ Args: { "p_asset_id"?: string,"p_equipment_id": string,"p_hold_minutes"?: number,"p_notes"?: string,"p_period": unknown,"p_quantity": number,"p_source_id": string,"p_source_line_id"?: string,"p_source_type": Database["public"]['Enums']["reservation_source"],"p_status"?: Database["public"]['Enums']["reservation_status"],"p_warehouse_id": string }; Returns: {
              "asset_id": string | null,
"created_at": string,
"created_by": string | null,
"equipment_id": string,
"expires_at": string | null,
"id": string,
"notes": string | null,
"period": unknown,
"quantity": number,
"release_reason": string | null,
"released_at": string | null,
"source_id": string,
"source_line_id": string | null,
"source_type": Database["public"]['Enums']["reservation_source"],
"status": Database["public"]['Enums']["reservation_status"],
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "inventory_reservations"
        isOneToOne: false
        isSetofReturn: true
      } },
"reserve_project_equipment":
{ Args: { "p_project_id": string,"p_requirement_ids"?: (string)[] }; Returns: number
                           },
"return_allocation":
{ Args: { "p_allocation_id": string,"p_charge_amount"?: number,"p_charge_to_customer"?: boolean,"p_condition"?: Database["public"]['Enums']["asset_condition"],"p_damage_description"?: string,"p_photos"?: Json,"p_quantity_damaged"?: number,"p_quantity_missing"?: number,"p_quantity_ok": number,"p_repair_cost_estimate"?: number,"p_return_id": string }; Returns: {
              "allocation_id": string | null,
"asset_id": string | null,
"charge_amount": number | null,
"charge_to_customer": boolean,
"condition": Database["public"]['Enums']["asset_condition"] | null,
"created_at": string,
"damage_description": string | null,
"equipment_id": string,
"id": string,
"inspected_at": string,
"inspected_by": string | null,
"photos": NonNullable<Json>,
"quantity_damaged": number,
"quantity_inspected": number,
"quantity_missing": number,
"quantity_ok": number,
"repair_cost_estimate": number | null,
"result": Database["public"]['Enums']["inspection_result"],
"return_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_inspections"
        isOneToOne: true
        isSetofReturn: false
      } },
"revise_event_budget":
{ Args: { "p_project_id": string }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"expected_margin_percent": number,
"id": string,
"notes": string | null,
"project_id": string,
"source_version_id": string | null,
"status": Database["public"]['Enums']["budget_status"],
"total_actual_cost": number,
"total_estimated_cost": number,
"total_revenue": number,
"updated_at": string,
"updated_by": string | null,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "event_budgets"
        isOneToOne: true
        isSetofReturn: false
      } },
"revise_quotation":
{ Args: { "p_quotation_id": string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"contact_id": string | null,
"converted_order_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_amount": number,
"discount_total": number,
"document_id": string | null,
"ends_at": string,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"quotation_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"request_id": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["quotation_status"],
"subtotal": number,
"supersedes_id": string | null,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null,
"version": number,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_quotations"
        isOneToOne: true
        isSetofReturn: false
      } },
"run_scheduled_notifications":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"schedule_maintenance":
{ Args: { "p_asset_id"?: string,"p_description"?: string,"p_equipment_id": string,"p_kind"?: Database["public"]['Enums']["maintenance_kind"],"p_period": unknown,"p_quantity"?: number,"p_supplier_id"?: string,"p_warehouse_id": string }; Returns: {
              "asset_id": string | null,
"completed_at": string | null,
"cost": number | null,
"created_at": string,
"created_by": string | null,
"description": string | null,
"equipment_id": string,
"id": string,
"kind": Database["public"]['Enums']["maintenance_kind"],
"outcome": string | null,
"performed_by": string | null,
"quantity": number,
"reservation_id": string | null,
"scheduled_period": unknown,
"started_at": string | null,
"status": Database["public"]['Enums']["maintenance_status"],
"supplier_id": string | null,
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_maintenance_records"
        isOneToOne: true
        isSetofReturn: false
      } },
"search_customers":
{ Args: { "p_limit"?: number,"p_query": string }; Returns: {
              "customer_number": string,"display_name": string,"email": string,"id": string,"phone": string,"type": Database["public"]['Enums']["customer_type"]
            }[]
                           },
"send_event_proposal":
{ Args: { "p_proposal_id": string,"p_to_email"?: string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_notes": string | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"current_version_id": string | null,
"customer_id": string,
"id": string,
"internal_notes": string | null,
"notes": string | null,
"payment_terms": string | null,
"project_id": string,
"proposal_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"status": Database["public"]['Enums']["quotation_status"],
"terms_and_conditions": string | null,
"title": string,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "event_proposals"
        isOneToOne: true
        isSetofReturn: false
      } },
"send_rental_quotation":
{ Args: { "p_quotation_id": string,"p_to_email"?: string }; Returns: {
              "acceptance_method": Database["public"]['Enums']["acceptance_method"] | null,
"acceptance_recorded_by": string | null,
"accepted_at": string | null,
"accepted_by_name": string | null,
"contact_id": string | null,
"converted_order_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_amount": number,
"discount_total": number,
"document_id": string | null,
"ends_at": string,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"quotation_number": string,
"rejected_at": string | null,
"rejection_reason": string | null,
"request_id": string | null,
"sent_at": string | null,
"sent_to_email": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["quotation_status"],
"subtotal": number,
"supersedes_id": string | null,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"valid_until": string | null,
"version": number,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_quotations"
        isOneToOne: true
        isSetofReturn: false
      } },
"settle_rental_deposit":
{ Args: { "p_account_id"?: string,"p_deposit_id": string,"p_reason"?: string,"p_refund_method"?: Database["public"]['Enums']["payment_method"],"p_retain_amount"?: number }; Returns: {
              "amount": number,
"created_at": string,
"created_by": string | null,
"currency": string,
"id": string,
"method": string | null,
"notes": string | null,
"order_id": string,
"payment_id": string | null,
"reason": string | null,
"received_at": string | null,
"refund_payment_id": string | null,
"refunded_amount": number,
"retained_amount": number,
"settled_at": string | null,
"status": Database["public"]['Enums']["deposit_status"],
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_deposits"
        isOneToOne: true
        isSetofReturn: false
      } },
"ship_transfer":
{ Args: { "p_transfer_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"from_warehouse_id": string,
"id": string,
"notes": string | null,
"received_at": string | null,
"shipped_at": string | null,
"status": Database["public"]['Enums']["transfer_status"],
"to_warehouse_id": string,
"transfer_number": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "inventory_transfers"
        isOneToOne: true
        isSetofReturn: false
      } },
"start_maintenance":
{ Args: { "p_id": string }; Returns: {
              "asset_id": string | null,
"completed_at": string | null,
"cost": number | null,
"created_at": string,
"created_by": string | null,
"description": string | null,
"equipment_id": string,
"id": string,
"kind": Database["public"]['Enums']["maintenance_kind"],
"outcome": string | null,
"performed_by": string | null,
"quantity": number,
"reservation_id": string | null,
"scheduled_period": unknown,
"started_at": string | null,
"status": Database["public"]['Enums']["maintenance_status"],
"supplier_id": string | null,
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "equipment_maintenance_records"
        isOneToOne: true
        isSetofReturn: false
      } },
"submit_event_brief":
{ Args: { "p_payload": Json }; Returns: {
              "assigned_to": string | null,
"brief_number": string,
"catering_requirements": string | null,
"city": string | null,
"company_name": string | null,
"contact_email": string | null,
"contact_name": string,
"contact_phone": string | null,
"converted_project_id": string | null,
"created_at": string,
"created_by": string | null,
"creative_direction": string | null,
"currency": string,
"customer_id": string | null,
"customer_type": Database["public"]['Enums']["customer_type"] | null,
"declined_reason": string | null,
"duration_hours": number | null,
"entertainment_requirements": string | null,
"estimated_budget": number | null,
"event_date": string | null,
"event_end_date": string | null,
"event_type": Database["public"]['Enums']["event_type"],
"expected_attendees": number | null,
"furniture_requirements": string | null,
"id": string,
"idempotency_key": string | null,
"internal_notes": string | null,
"ip_address": string | null,
"lead_id": string | null,
"led_requirements": string | null,
"lighting_requirements": string | null,
"location_address": Json | null,
"location_name": string | null,
"metadata": NonNullable<Json>,
"notes": string | null,
"objectives": string | null,
"reference_files": NonNullable<Json>,
"sound_requirements": string | null,
"source": Database["public"]['Enums']["request_source"],
"stage_requirements": string | null,
"start_time": string | null,
"status": Database["public"]['Enums']["event_brief_status"],
"technical_requirements": string | null,
"title": string,
"updated_at": string,
"updated_by": string | null,
"user_agent": string | null,
"venue_needed": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "event_briefs"
        isOneToOne: true
        isSetofReturn: false
      } },
"submit_rental_request":
{ Args: { "p_payload": Json }; Returns: {
              "assigned_to": string | null,
"company_name": string | null,
"contact_email": string | null,
"contact_name": string,
"contact_phone": string | null,
"converted_order_id": string | null,
"converted_quotation_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string | null,
"customer_type": Database["public"]['Enums']["customer_type"] | null,
"declined_reason": string | null,
"delivery_address": Json | null,
"delivery_required": boolean,
"ends_at": string,
"estimated_subtotal": number,
"estimated_total": number,
"event_type": string | null,
"id": string,
"idempotency_key": string | null,
"internal_notes": string | null,
"ip_address": string | null,
"kind": Database["public"]['Enums']["rental_request_kind"],
"lead_id": string | null,
"metadata": NonNullable<Json>,
"notes": string | null,
"request_number": string,
"source": Database["public"]['Enums']["request_source"],
"starts_at": string,
"status": Database["public"]['Enums']["rental_request_status"],
"updated_at": string,
"updated_by": string | null,
"user_agent": string | null,
"venue_name": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "rental_requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"transition_delivery":
{ Args: { "p_id": string,"p_status": Database["public"]['Enums']["delivery_status"] }; Returns: {
              "address": Json | null,
"arrived_at": string | null,
"checkout_id": string | null,
"completed_at": string | null,
"contact_name": string | null,
"contact_phone": string | null,
"cost": number,
"created_at": string,
"created_by": string | null,
"delivery_number": string,
"departed_at": string | null,
"distance_km": number | null,
"driver_id": string | null,
"event_project_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["delivery_kind"],
"notes": string | null,
"proof_photos": NonNullable<Json>,
"rental_order_id": string | null,
"return_id": string | null,
"scheduled_window": unknown,
"signature_path": string | null,
"status": Database["public"]['Enums']["delivery_status"],
"transfer_id": string | null,
"updated_at": string,
"updated_by": string | null,
"vehicle_id": string | null,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "deliveries"
        isOneToOne: true
        isSetofReturn: false
      } },
"transition_event_project":
{ Args: { "p_project_id": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["event_project_status"] }; Returns: {
              "actual_cost": number,
"approved_at": string | null,
"approved_by": string | null,
"approved_proposal_id": string | null,
"approved_version_id": string | null,
"brief_id": string | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"city": string | null,
"closed_at": string | null,
"contact_id": string | null,
"contract_value": number,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"description": string | null,
"dismantle_ends_at": string | null,
"ends_at": string | null,
"estimated_cost": number,
"event_type": Database["public"]['Enums']["event_type"],
"expected_attendees": number | null,
"id": string,
"internal_notes": string | null,
"lead_id": string | null,
"lost_reason": string | null,
"metadata": NonNullable<Json>,
"project_manager_id": string | null,
"project_number": string,
"risk_notes": string | null,
"sales_owner_id": string | null,
"setup_starts_at": string | null,
"starts_at": string | null,
"status": Database["public"]['Enums']["event_project_status"],
"title": string,
"updated_at": string,
"updated_by": string | null,
"venue_address": Json | null,
"venue_name": string | null,
"warehouse_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "event_projects"
        isOneToOne: true
        isSetofReturn: false
      } },
"transition_expense":
{ Args: { "p_account_id"?: string,"p_id": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["expense_status"] }; Returns: {
              "amount": number,
"approved_at": string | null,
"approved_by": string | null,
"budget_item_id": string | null,
"category_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"description": string,
"event_project_id": string | null,
"expense_date": string,
"expense_number": string,
"id": string,
"notes": string | null,
"paid_at": string | null,
"paid_from_account_id": string | null,
"payment_id": string | null,
"receipt_path": string | null,
"rejection_reason": string | null,
"rental_order_id": string | null,
"status": Database["public"]['Enums']["expense_status"],
"submitted_at": string | null,
"submitted_by": string | null,
"supplier_id": string | null,
"tax_amount": number,
"total": number | null,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "expenses"
        isOneToOne: true
        isSetofReturn: false
      } },
"transition_purchase_order":
{ Args: { "p_id": string,"p_status": Database["public"]['Enums']["purchase_order_status"] }; Returns: {
              "approved_by": string | null,
"cancelled_at": string | null,
"confirmed_at": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"delivery_address": Json | null,
"discount_total": number,
"document_id": string | null,
"event_project_id": string | null,
"expected_delivery_at": string | null,
"id": string,
"internal_notes": string | null,
"net_total": number,
"notes": string | null,
"payment_terms": string | null,
"po_number": string,
"received_at": string | null,
"rental_order_id": string | null,
"sent_at": string | null,
"status": Database["public"]['Enums']["purchase_order_status"],
"subtotal": number,
"supplier_id": string,
"supplier_requirement_id": string | null,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "purchase_orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"transition_rental_order":
{ Args: { "p_order_id": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["rental_order_status"] }; Returns: {
              "activated_at": string | null,
"cancellation_reason": string | null,
"cancelled_at": string | null,
"completed_at": string | null,
"confirmed_at": string | null,
"confirmed_by": string | null,
"contact_id": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"customer_id": string,
"delivery_address": Json | null,
"delivery_required": boolean,
"deposit_required": number,
"deposit_status": Database["public"]['Enums']["deposit_status"],
"discount_total": number,
"dispatched_at": string | null,
"ends_at": string,
"final_invoice_id": string | null,
"id": string,
"internal_notes": string | null,
"metadata": NonNullable<Json>,
"net_total": number,
"notes": string | null,
"order_number": string,
"owner_id": string | null,
"payment_terms": string | null,
"pick_list_document_id": string | null,
"quotation_id": string | null,
"request_id": string | null,
"return_due_at": string | null,
"returned_at": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["rental_order_status"],
"subtotal": number,
"tax_total": number,
"terms_and_conditions": string | null,
"total": number,
"updated_at": string,
"updated_by": string | null,
"warehouse_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "rental_orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"transition_supplier_bill":
{ Args: { "p_bill_id": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["supplier_bill_status"] }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"bill_date": string,
"bill_number": string,
"category": string | null,
"created_at": string,
"created_by": string | null,
"currency": string,
"description": string | null,
"due_date": string | null,
"event_project_id": string | null,
"id": string,
"net_total": number,
"notes": string | null,
"paid_total": number,
"purchase_order_id": string | null,
"rental_order_id": string | null,
"status": Database["public"]['Enums']["supplier_bill_status"],
"storage_path": string | null,
"supplier_id": string,
"tax_total": number,
"total": number,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "supplier_bills"
        isOneToOne: true
        isSetofReturn: false
      } },
"unaccent_lite":
{ Args: { "p": string }; Returns: string
                           },
"vat_summary":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "collected": number,"credited": number,"deductible_bills": number,"deductible_expenses": number,"net_payable": number,"period": string
            }[]
                           }
          }
          Enums: {
            "acceptance_method": "EMAIL"|"SIGNED_DOCUMENT"|"VERBAL"|"PORTAL"|"PURCHASE_ORDER"|"OTHER","account_type": "BANK"|"CASH"|"MOBILE_MONEY"|"OTHER","allocation_status": "ALLOCATED"|"PICKED"|"CHECKED_OUT"|"RETURNED"|"CANCELLED","asset_condition": "NEW"|"GOOD"|"FAIR"|"POOR"|"DAMAGED","asset_status": "IN_STOCK"|"CHECKED_OUT"|"IN_MAINTENANCE"|"DAMAGED"|"LOST"|"RETIRED","assignment_status": "PLANNED"|"CONFIRMED"|"COMPLETED"|"CANCELLED","availability_kind": "AVAILABLE"|"UNAVAILABLE"|"LEAVE"|"SICK"|"TRAINING","budget_status": "DRAFT"|"APPROVED"|"LOCKED","business_division": "RENTAL"|"EVENT_PRODUCTION","checklist_kind": "INSTALLATION"|"TECHNICAL"|"SAFETY"|"DISMANTLING"|"CUSTOM","checkout_status": "DRAFT"|"PICKING"|"COMPLETED"|"CANCELLED","cost_source": "EXPENSE"|"SUPPLIER_BILL"|"TIMESHEET"|"INTERNAL_EQUIPMENT"|"TRANSPORT"|"STAFF_ASSIGNMENT"|"OTHER","credit_note_status": "DRAFT"|"ISSUED"|"APPLIED"|"CANCELLED","customer_type": "INDIVIDUAL"|"COMPANY"|"AGENCY"|"VENUE"|"GOVERNMENT"|"OTHER","delivery_kind": "DELIVERY"|"PICKUP"|"TRANSFER","delivery_status": "PLANNED"|"LOADING"|"IN_TRANSIT"|"DELIVERED"|"RETURNING"|"RETURNED"|"CANCELLED","deposit_status": "PENDING"|"HELD"|"PARTIALLY_RETAINED"|"RETAINED"|"REFUNDED"|"WAIVED","deposit_transaction_type": "RECEIVED"|"RETAINED"|"REFUNDED"|"WAIVED"|"APPLIED_TO_INVOICE","document_kind": "PROPOSAL"|"QUOTATION"|"INVOICE"|"CREDIT_NOTE"|"CONTRACT"|"PICK_LIST"|"DELIVERY_NOTE"|"RETURN_NOTE"|"PURCHASE_ORDER"|"RECEIPT"|"OTHER","email_status": "QUEUED"|"SENT"|"FAILED"|"SKIPPED_NO_PROVIDER","event_brief_status": "NEW"|"REVIEWING"|"CONVERTED"|"DECLINED","event_project_status": "LEAD"|"BRIEFING"|"CONCEPT_DEVELOPMENT"|"PROPOSAL_PREPARATION"|"NEGOTIATION"|"APPROVED"|"PRE_PRODUCTION"|"PRODUCTION"|"EVENT_LIVE"|"DISMANTLING"|"FINANCIAL_CLOSURE"|"COMPLETED"|"CANCELLED"|"LOST","event_type": "CORPORATE"|"CONCERT"|"FESTIVAL"|"WEDDING"|"CONFERENCE"|"PRIVATE_PARTY"|"BRAND_ACTIVATION"|"PRODUCT_LAUNCH"|"EXHIBITION"|"OTHER","expense_status": "DRAFT"|"SUBMITTED"|"APPROVED"|"REJECTED"|"PAID","incident_severity": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL","incident_status": "OPEN"|"IN_PROGRESS"|"RESOLVED","inspection_result": "OK"|"DAMAGED"|"MISSING"|"NEEDS_MAINTENANCE","invoice_kind": "STANDARD"|"DEPOSIT"|"FINAL"|"PROFORMA","invoice_status": "DRAFT"|"ISSUED"|"PARTIALLY_PAID"|"PAID"|"CANCELLED","lead_activity_type": "NOTE"|"CALL"|"EMAIL"|"MEETING"|"STATUS_CHANGE"|"TASK"|"SYSTEM","lead_source": "WEBSITE"|"REFERRAL"|"SOCIAL"|"PHONE"|"EMAIL"|"EVENT"|"PARTNER"|"OTHER","lead_status": "NEW"|"CONTACTED"|"QUALIFIED"|"PROPOSAL"|"NEGOTIATION"|"WON"|"LOST","maintenance_kind": "PREVENTIVE"|"REPAIR"|"INSPECTION"|"CALIBRATION","maintenance_status": "SCHEDULED"|"IN_PROGRESS"|"COMPLETED"|"CANCELLED","milestone_status": "PENDING"|"IN_PROGRESS"|"DONE"|"SKIPPED","movement_type": "RECEIPT"|"CHECKOUT"|"RETURN"|"TRANSFER_OUT"|"TRANSFER_IN"|"ADJUSTMENT"|"WRITE_OFF"|"MAINTENANCE_OUT"|"MAINTENANCE_IN","notification_channel": "IN_APP"|"EMAIL","notification_type": "RENTAL_REQUEST_NEW"|"EVENT_INQUIRY_NEW"|"QUOTATION_SENT"|"QUOTATION_ACCEPTED"|"ORDER_CONFIRMED"|"DELIVERY_UPCOMING"|"EQUIPMENT_RETURN"|"EVENT_UPCOMING"|"TASK_DEADLINE"|"PAYMENT_RECEIVED"|"OUTSTANDING_BALANCE"|"MAINTENANCE_ALERT"|"SYSTEM","payment_direction": "INBOUND"|"OUTBOUND","payment_method": "CASH"|"BANK_TRANSFER"|"CHEQUE"|"CARD_TERMINAL"|"ONLINE","payment_status": "PENDING"|"CONFIRMED"|"FAILED"|"REFUNDED"|"CANCELLED","price_rule_type": "VOLUME_DISCOUNT"|"DURATION_DISCOUNT"|"SEASONAL_ADJUSTMENT"|"CUSTOMER_TYPE_DISCOUNT","proposal_item_category": "EQUIPMENT"|"SERVICE"|"STAFF"|"SUPPLIER"|"LOGISTICS"|"VENUE"|"CATERING"|"ENTERTAINMENT"|"DECORATION"|"FEE"|"OTHER","proposal_version_status": "DRAFT"|"ISSUED"|"SUPERSEDED","purchase_order_status": "DRAFT"|"SENT"|"CONFIRMED"|"PARTIALLY_RECEIVED"|"RECEIVED"|"CANCELLED","quotation_status": "DRAFT"|"SENT"|"ACCEPTED"|"REJECTED"|"EXPIRED"|"CANCELLED"|"SUPERSEDED","rate_kind": "HOURLY"|"DAILY"|"EVENT","rental_delivery_kind": "DELIVERY"|"CUSTOMER_PICKUP"|"RETURN_PICKUP"|"CUSTOMER_RETURN","rental_incident_type": "DAMAGE"|"LOSS"|"LATE_RETURN"|"MISSING_ITEM"|"MALFUNCTION"|"OTHER","rental_order_status": "DRAFT"|"PENDING_APPROVAL"|"PENDING_PAYMENT"|"CONFIRMED"|"PREPARING"|"DISPATCHED"|"ACTIVE"|"RETURN_PENDING"|"COMPLETED"|"CANCELLED","rental_request_kind": "BOOKING"|"QUOTATION","rental_request_status": "NEW"|"REVIEWING"|"QUOTED"|"CONVERTED"|"DECLINED"|"CANCELLED","rental_return_status": "SCHEDULED"|"RECEIVED"|"INSPECTED"|"CLOSED","request_source": "WEBSITE"|"PHONE"|"EMAIL"|"WALK_IN"|"ADMIN"|"PARTNER","requirement_status": "REQUIRED"|"RESERVED"|"ORDERED"|"ALLOCATED"|"FULFILLED"|"CANCELLED","reservation_source": "RENTAL_ORDER"|"EVENT_PROJECT"|"MAINTENANCE"|"INTERNAL","reservation_status": "HELD"|"CONFIRMED"|"FULFILLED"|"RELEASED"|"EXPIRED","return_status": "OPEN"|"INSPECTED"|"CLOSED","staff_type": "EMPLOYEE"|"FREELANCER","supplier_bill_status": "DRAFT"|"RECEIVED"|"APPROVED"|"PARTIALLY_PAID"|"PAID"|"CANCELLED","task_priority": "LOW"|"MEDIUM"|"HIGH"|"URGENT","task_status": "TODO"|"IN_PROGRESS"|"BLOCKED"|"DONE"|"CANCELLED","timeline_kind": "LOAD_IN"|"SETUP"|"REHEARSAL"|"SOUNDCHECK"|"DOORS"|"SHOW"|"BREAK"|"SPEECH"|"DISMANTLE"|"LOAD_OUT"|"OTHER","timeline_status": "PLANNED"|"IN_PROGRESS"|"DONE"|"SKIPPED","timesheet_status": "DRAFT"|"SUBMITTED"|"APPROVED"|"REJECTED","tracking_type": "SERIALIZED"|"BULK","transaction_type": "PAYMENT_IN"|"PAYMENT_OUT"|"EXPENSE"|"SUPPLIER_PAYMENT"|"REFUND"|"DEPOSIT_IN"|"DEPOSIT_OUT"|"TRANSFER"|"ADJUSTMENT","transfer_status": "DRAFT"|"IN_TRANSIT"|"RECEIVED"|"CANCELLED","vehicle_status": "AVAILABLE"|"IN_USE"|"MAINTENANCE"|"RETIRED"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "acceptance_method": ["EMAIL", "SIGNED_DOCUMENT", "VERBAL", "PORTAL", "PURCHASE_ORDER", "OTHER"],"account_type": ["BANK", "CASH", "MOBILE_MONEY", "OTHER"],"allocation_status": ["ALLOCATED", "PICKED", "CHECKED_OUT", "RETURNED", "CANCELLED"],"asset_condition": ["NEW", "GOOD", "FAIR", "POOR", "DAMAGED"],"asset_status": ["IN_STOCK", "CHECKED_OUT", "IN_MAINTENANCE", "DAMAGED", "LOST", "RETIRED"],"assignment_status": ["PLANNED", "CONFIRMED", "COMPLETED", "CANCELLED"],"availability_kind": ["AVAILABLE", "UNAVAILABLE", "LEAVE", "SICK", "TRAINING"],"budget_status": ["DRAFT", "APPROVED", "LOCKED"],"business_division": ["RENTAL", "EVENT_PRODUCTION"],"checklist_kind": ["INSTALLATION", "TECHNICAL", "SAFETY", "DISMANTLING", "CUSTOM"],"checkout_status": ["DRAFT", "PICKING", "COMPLETED", "CANCELLED"],"cost_source": ["EXPENSE", "SUPPLIER_BILL", "TIMESHEET", "INTERNAL_EQUIPMENT", "TRANSPORT", "STAFF_ASSIGNMENT", "OTHER"],"credit_note_status": ["DRAFT", "ISSUED", "APPLIED", "CANCELLED"],"customer_type": ["INDIVIDUAL", "COMPANY", "AGENCY", "VENUE", "GOVERNMENT", "OTHER"],"delivery_kind": ["DELIVERY", "PICKUP", "TRANSFER"],"delivery_status": ["PLANNED", "LOADING", "IN_TRANSIT", "DELIVERED", "RETURNING", "RETURNED", "CANCELLED"],"deposit_status": ["PENDING", "HELD", "PARTIALLY_RETAINED", "RETAINED", "REFUNDED", "WAIVED"],"deposit_transaction_type": ["RECEIVED", "RETAINED", "REFUNDED", "WAIVED", "APPLIED_TO_INVOICE"],"document_kind": ["PROPOSAL", "QUOTATION", "INVOICE", "CREDIT_NOTE", "CONTRACT", "PICK_LIST", "DELIVERY_NOTE", "RETURN_NOTE", "PURCHASE_ORDER", "RECEIPT", "OTHER"],"email_status": ["QUEUED", "SENT", "FAILED", "SKIPPED_NO_PROVIDER"],"event_brief_status": ["NEW", "REVIEWING", "CONVERTED", "DECLINED"],"event_project_status": ["LEAD", "BRIEFING", "CONCEPT_DEVELOPMENT", "PROPOSAL_PREPARATION", "NEGOTIATION", "APPROVED", "PRE_PRODUCTION", "PRODUCTION", "EVENT_LIVE", "DISMANTLING", "FINANCIAL_CLOSURE", "COMPLETED", "CANCELLED", "LOST"],"event_type": ["CORPORATE", "CONCERT", "FESTIVAL", "WEDDING", "CONFERENCE", "PRIVATE_PARTY", "BRAND_ACTIVATION", "PRODUCT_LAUNCH", "EXHIBITION", "OTHER"],"expense_status": ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "PAID"],"incident_severity": ["LOW", "MEDIUM", "HIGH", "CRITICAL"],"incident_status": ["OPEN", "IN_PROGRESS", "RESOLVED"],"inspection_result": ["OK", "DAMAGED", "MISSING", "NEEDS_MAINTENANCE"],"invoice_kind": ["STANDARD", "DEPOSIT", "FINAL", "PROFORMA"],"invoice_status": ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "CANCELLED"],"lead_activity_type": ["NOTE", "CALL", "EMAIL", "MEETING", "STATUS_CHANGE", "TASK", "SYSTEM"],"lead_source": ["WEBSITE", "REFERRAL", "SOCIAL", "PHONE", "EMAIL", "EVENT", "PARTNER", "OTHER"],"lead_status": ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON", "LOST"],"maintenance_kind": ["PREVENTIVE", "REPAIR", "INSPECTION", "CALIBRATION"],"maintenance_status": ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"],"milestone_status": ["PENDING", "IN_PROGRESS", "DONE", "SKIPPED"],"movement_type": ["RECEIPT", "CHECKOUT", "RETURN", "TRANSFER_OUT", "TRANSFER_IN", "ADJUSTMENT", "WRITE_OFF", "MAINTENANCE_OUT", "MAINTENANCE_IN"],"notification_channel": ["IN_APP", "EMAIL"],"notification_type": ["RENTAL_REQUEST_NEW", "EVENT_INQUIRY_NEW", "QUOTATION_SENT", "QUOTATION_ACCEPTED", "ORDER_CONFIRMED", "DELIVERY_UPCOMING", "EQUIPMENT_RETURN", "EVENT_UPCOMING", "TASK_DEADLINE", "PAYMENT_RECEIVED", "OUTSTANDING_BALANCE", "MAINTENANCE_ALERT", "SYSTEM"],"payment_direction": ["INBOUND", "OUTBOUND"],"payment_method": ["CASH", "BANK_TRANSFER", "CHEQUE", "CARD_TERMINAL", "ONLINE"],"payment_status": ["PENDING", "CONFIRMED", "FAILED", "REFUNDED", "CANCELLED"],"price_rule_type": ["VOLUME_DISCOUNT", "DURATION_DISCOUNT", "SEASONAL_ADJUSTMENT", "CUSTOMER_TYPE_DISCOUNT"],"proposal_item_category": ["EQUIPMENT", "SERVICE", "STAFF", "SUPPLIER", "LOGISTICS", "VENUE", "CATERING", "ENTERTAINMENT", "DECORATION", "FEE", "OTHER"],"proposal_version_status": ["DRAFT", "ISSUED", "SUPERSEDED"],"purchase_order_status": ["DRAFT", "SENT", "CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"],"quotation_status": ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED", "CANCELLED", "SUPERSEDED"],"rate_kind": ["HOURLY", "DAILY", "EVENT"],"rental_delivery_kind": ["DELIVERY", "CUSTOMER_PICKUP", "RETURN_PICKUP", "CUSTOMER_RETURN"],"rental_incident_type": ["DAMAGE", "LOSS", "LATE_RETURN", "MISSING_ITEM", "MALFUNCTION", "OTHER"],"rental_order_status": ["DRAFT", "PENDING_APPROVAL", "PENDING_PAYMENT", "CONFIRMED", "PREPARING", "DISPATCHED", "ACTIVE", "RETURN_PENDING", "COMPLETED", "CANCELLED"],"rental_request_kind": ["BOOKING", "QUOTATION"],"rental_request_status": ["NEW", "REVIEWING", "QUOTED", "CONVERTED", "DECLINED", "CANCELLED"],"rental_return_status": ["SCHEDULED", "RECEIVED", "INSPECTED", "CLOSED"],"request_source": ["WEBSITE", "PHONE", "EMAIL", "WALK_IN", "ADMIN", "PARTNER"],"requirement_status": ["REQUIRED", "RESERVED", "ORDERED", "ALLOCATED", "FULFILLED", "CANCELLED"],"reservation_source": ["RENTAL_ORDER", "EVENT_PROJECT", "MAINTENANCE", "INTERNAL"],"reservation_status": ["HELD", "CONFIRMED", "FULFILLED", "RELEASED", "EXPIRED"],"return_status": ["OPEN", "INSPECTED", "CLOSED"],"staff_type": ["EMPLOYEE", "FREELANCER"],"supplier_bill_status": ["DRAFT", "RECEIVED", "APPROVED", "PARTIALLY_PAID", "PAID", "CANCELLED"],"task_priority": ["LOW", "MEDIUM", "HIGH", "URGENT"],"task_status": ["TODO", "IN_PROGRESS", "BLOCKED", "DONE", "CANCELLED"],"timeline_kind": ["LOAD_IN", "SETUP", "REHEARSAL", "SOUNDCHECK", "DOORS", "SHOW", "BREAK", "SPEECH", "DISMANTLE", "LOAD_OUT", "OTHER"],"timeline_status": ["PLANNED", "IN_PROGRESS", "DONE", "SKIPPED"],"timesheet_status": ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],"tracking_type": ["SERIALIZED", "BULK"],"transaction_type": ["PAYMENT_IN", "PAYMENT_OUT", "EXPENSE", "SUPPLIER_PAYMENT", "REFUND", "DEPOSIT_IN", "DEPOSIT_OUT", "TRANSFER", "ADJUSTMENT"],"transfer_status": ["DRAFT", "IN_TRANSIT", "RECEIVED", "CANCELLED"],"vehicle_status": ["AVAILABLE", "IN_USE", "MAINTENANCE", "RETIRED"]
          }
        }
} as const
