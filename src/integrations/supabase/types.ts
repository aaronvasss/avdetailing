export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      app_error_logs: {
        Row: {
          booking_id: string | null
          code: string | null
          context: NonNullable<Json>
          error_id: string | null
          function_name: string | null
          id: string
          message: string
          occurred_at: string
          resolved_at: string | null
          resolved_by: string | null
          route: string | null
          severity: string
          source: string
          stack: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          code?: string | null
          context?: NonNullable<Json>
          error_id?: string | null
          function_name?: string | null
          id?: string
          message: string
          occurred_at?: string
          resolved_at?: string | null
          resolved_by?: string | null
          route?: string | null
          severity?: string
          source?: string
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          booking_id?: string | null
          code?: string | null
          context?: NonNullable<Json>
          error_id?: string | null
          function_name?: string | null
          id?: string
          message?: string
          occurred_at?: string
          resolved_at?: string | null
          resolved_by?: string | null
          route?: string | null
          severity?: string
          source?: string
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      blocked_dates: {
        Row: {
          blocked_date: string
          created_at: string
          created_by: string | null
          id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          blocked_date: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string | null
        }
        Update: {
          blocked_date?: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      booking_add_ons: {
        Row: {
          add_on_id: string | null
          booking_id: string
          created_at: string
          id: string
          name: string
          price: number
        }
        ComputedFields: never
        Insert: {
          add_on_id?: string | null
          booking_id: string
          created_at?: string
          id?: string
          name: string
          price: number
        }
        Update: {
          add_on_id?: string | null
          booking_id?: string
          created_at?: string
          id?: string
          name?: string
          price?: number
        }
        Relationships: [
          {
            foreignKeyName: "booking_add_ons_add_on_id_fkey"
            columns: ["add_on_id"]
            isOneToOne: false
            referencedRelation: "service_add_ons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_add_ons_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_audit_log: {
        Row: {
          action: string
          booking_id: string
          booking_user_id: string | null
          changed_by: string | null
          created_at: string
          field: string | null
          id: string
          new_value: string | null
          old_value: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          booking_id: string
          booking_user_id?: string | null
          changed_by?: string | null
          created_at?: string
          field?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
        }
        Update: {
          action?: string
          booking_id?: string
          booking_user_id?: string | null
          changed_by?: string | null
          created_at?: string
          field?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
        }
        Relationships: []
      }
      booking_checklist_items: {
        Row: {
          booking_id: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          id: string
          is_completed: boolean
          item_text: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          is_completed?: boolean
          item_text: string
        }
        Update: {
          booking_id?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          is_completed?: boolean
          item_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_checklist_items_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_costs: {
        Row: {
          booking_id: string
          expense_note: string | null
          extra_expense: number | null
          travel_miles: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          expense_note?: string | null
          extra_expense?: number | null
          travel_miles?: number | null
          updated_at?: string
        }
        Update: {
          booking_id?: string
          expense_note?: string | null
          extra_expense?: number | null
          travel_miles?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_costs_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_internal_notes: {
        Row: {
          booking_id: string
          created_at: string
          created_by: string | null
          id: string
          note: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          note: string
          updated_at?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_internal_notes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_notification_log: {
        Row: {
          booking_id: string
          created_at: string
          error_message: string | null
          id: string
          notification_type: string
          recipient: string
          status: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          notification_type: string
          recipient: string
          status?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          notification_type?: string
          recipient?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_notification_log_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_photos: {
        Row: {
          booking_id: string
          caption: string | null
          created_at: string
          id: string
          photo_type: string
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          caption?: string | null
          created_at?: string
          id?: string
          photo_type: string
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          booking_id?: string
          caption?: string | null
          created_at?: string
          id?: string
          photo_type?: string
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_photos_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_ratings: {
        Row: {
          booking_id: string
          comment: string | null
          created_at: string
          customer_name: string | null
          id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          comment?: string | null
          created_at?: string
          customer_name?: string | null
          id?: string
          rating: number
        }
        Update: {
          booking_id?: string
          comment?: string | null
          created_at?: string
          customer_name?: string | null
          id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "booking_ratings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          actual_duration_minutes: number | null
          add_ons_total: number | null
          address_id: string | null
          address_notes: string | null
          aircraft_type: string | null
          assigned_worker_id: string | null
          boat_brand: string | null
          boat_length: string | null
          boat_type: string | null
          client_id: string | null
          clock_in_at: string | null
          clock_out_at: string | null
          completed_at: string | null
          created_at: string
          custom_service_description: string | null
          customer_notes: string | null
          deposit_amount: number | null
          duration_minutes: number | null
          guest_email: string | null
          guest_name: string | null
          guest_phone: string | null
          id: string
          in_progress_at: string | null
          in_progress_sms_sent: boolean | null
          license_plate: string | null
          manage_token: string | null
          membership_id: string | null
          payment_method: string | null
          payment_status: string | null
          reminder_consent_at: string | null
          reminder_email_consent: boolean
          reminder_sms_consent: boolean
          scheduled_date: string
          scheduled_time: string
          sent_confirmation: boolean | null
          service_address: string | null
          service_city: string | null
          service_id: string
          service_state: string | null
          service_zip: string | null
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          subtotal: number | null
          tail_number: string | null
          tip_amount: number | null
          total_price: number | null
          updated_at: string
          user_id: string | null
          vehicle_color: string | null
          vehicle_id: string | null
          vehicle_make: string | null
          vehicle_model: string | null
          vehicle_size: string | null
          vehicle_type: string | null
          vehicle_year: number | null
          worker_pay_rate: number | null
          worker_pay_type: string | null
        }
        ComputedFields: never
        Insert: {
          actual_duration_minutes?: number | null
          add_ons_total?: number | null
          address_id?: string | null
          address_notes?: string | null
          aircraft_type?: string | null
          assigned_worker_id?: string | null
          boat_brand?: string | null
          boat_length?: string | null
          boat_type?: string | null
          client_id?: string | null
          clock_in_at?: string | null
          clock_out_at?: string | null
          completed_at?: string | null
          created_at?: string
          custom_service_description?: string | null
          customer_notes?: string | null
          deposit_amount?: number | null
          duration_minutes?: number | null
          guest_email?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          id?: string
          in_progress_at?: string | null
          in_progress_sms_sent?: boolean | null
          license_plate?: string | null
          manage_token?: string | null
          membership_id?: string | null
          payment_method?: string | null
          payment_status?: string | null
          reminder_consent_at?: string | null
          reminder_email_consent?: boolean
          reminder_sms_consent?: boolean
          scheduled_date: string
          scheduled_time: string
          sent_confirmation?: boolean | null
          service_address?: string | null
          service_city?: string | null
          service_id: string
          service_state?: string | null
          service_zip?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          subtotal?: number | null
          tail_number?: string | null
          tip_amount?: number | null
          total_price?: number | null
          updated_at?: string
          user_id?: string | null
          vehicle_color?: string | null
          vehicle_id?: string | null
          vehicle_make?: string | null
          vehicle_model?: string | null
          vehicle_size?: string | null
          vehicle_type?: string | null
          vehicle_year?: number | null
          worker_pay_rate?: number | null
          worker_pay_type?: string | null
        }
        Update: {
          actual_duration_minutes?: number | null
          add_ons_total?: number | null
          address_id?: string | null
          address_notes?: string | null
          aircraft_type?: string | null
          assigned_worker_id?: string | null
          boat_brand?: string | null
          boat_length?: string | null
          boat_type?: string | null
          client_id?: string | null
          clock_in_at?: string | null
          clock_out_at?: string | null
          completed_at?: string | null
          created_at?: string
          custom_service_description?: string | null
          customer_notes?: string | null
          deposit_amount?: number | null
          duration_minutes?: number | null
          guest_email?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          id?: string
          in_progress_at?: string | null
          in_progress_sms_sent?: boolean | null
          license_plate?: string | null
          manage_token?: string | null
          membership_id?: string | null
          payment_method?: string | null
          payment_status?: string | null
          reminder_consent_at?: string | null
          reminder_email_consent?: boolean
          reminder_sms_consent?: boolean
          scheduled_date?: string
          scheduled_time?: string
          sent_confirmation?: boolean | null
          service_address?: string | null
          service_city?: string | null
          service_id?: string
          service_state?: string | null
          service_zip?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          subtotal?: number | null
          tail_number?: string | null
          tip_amount?: number | null
          total_price?: number | null
          updated_at?: string
          user_id?: string | null
          vehicle_color?: string | null
          vehicle_id?: string | null
          vehicle_make?: string | null
          vehicle_model?: string | null
          vehicle_size?: string | null
          vehicle_type?: string | null
          vehicle_year?: number | null
          worker_pay_rate?: number | null
          worker_pay_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "customer_addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "customer_memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "customer_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_settings: {
        Row: {
          created_at: string
          description: string | null
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          description?: string | null
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      card_authorizations: {
        Row: {
          amount_cents: number
          authorized_at: string
          booking_id: string
          id: string
          revoked_at: string | null
          terms_text: string
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          authorized_at?: string
          booking_id: string
          id?: string
          revoked_at?: string | null
          terms_text: string
          terms_version?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          authorized_at?: string
          booking_id?: string
          id?: string
          revoked_at?: string | null
          terms_text?: string
          terms_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_authorizations_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          city: string | null
          created_at: string
          email: string | null
          first_name: string | null
          full_name: string | null
          gate_code: string | null
          id: string
          last_name: string | null
          notes: string | null
          paint_sensitivity: string | null
          phone: string | null
          preferences: string | null
          source: string | null
          state: string | null
          total_lifetime_spend: number | null
          updated_at: string
          vehicles: NonNullable<Json>
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          full_name?: string | null
          gate_code?: string | null
          id?: string
          last_name?: string | null
          notes?: string | null
          paint_sensitivity?: string | null
          phone?: string | null
          preferences?: string | null
          source?: string | null
          state?: string | null
          total_lifetime_spend?: number | null
          updated_at?: string
          vehicles?: NonNullable<Json>
          zip?: string | null
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          full_name?: string | null
          gate_code?: string | null
          id?: string
          last_name?: string | null
          notes?: string | null
          paint_sensitivity?: string | null
          phone?: string | null
          preferences?: string | null
          source?: string | null
          state?: string | null
          total_lifetime_spend?: number | null
          updated_at?: string
          vehicles?: NonNullable<Json>
          zip?: string | null
        }
        Relationships: []
      }
      contacts: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          phone: string | null
          service: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          phone?: string | null
          service?: string | null
          source?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          phone?: string | null
          service?: string | null
          source?: string
        }
        Relationships: []
      }
      cost_settings: {
        Row: {
          drive_minutes_per_job: number
          id: boolean
          technician_hourly_rate: number
          travel_flat_amount: number | null
          travel_mode: string
          travel_rate_per_mile: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          drive_minutes_per_job?: number
          id?: boolean
          technician_hourly_rate?: number
          travel_flat_amount?: number | null
          travel_mode?: string
          travel_rate_per_mile?: number | null
          updated_at?: string
        }
        Update: {
          drive_minutes_per_job?: number
          id?: boolean
          technician_hourly_rate?: number
          travel_flat_amount?: number | null
          travel_mode?: string
          travel_rate_per_mile?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          city: string
          created_at: string
          id: string
          is_default: boolean | null
          label: string | null
          notes: string | null
          state: string
          street_address: string
          updated_at: string
          user_id: string
          zip_code: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_at?: string
          id?: string
          is_default?: boolean | null
          label?: string | null
          notes?: string | null
          state?: string
          street_address: string
          updated_at?: string
          user_id: string
          zip_code: string
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          is_default?: boolean | null
          label?: string | null
          notes?: string | null
          state?: string
          street_address?: string
          updated_at?: string
          user_id?: string
          zip_code?: string
        }
        Relationships: []
      }
      customer_memberships: {
        Row: {
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          membership_plan_id: string
          next_service_date: string | null
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          membership_plan_id: string
          next_service_date?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          membership_plan_id?: string
          next_service_date?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_memberships_membership_plan_id_fkey"
            columns: ["membership_plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memberships_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "customer_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_notification_preferences: {
        Row: {
          consent_version: string
          email_reminders: boolean
          marketing_emails: boolean
          sms_reminders: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_version?: string
          email_reminders?: boolean
          marketing_emails?: boolean
          sms_reminders?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          consent_version?: string
          email_reminders?: boolean
          marketing_emails?: boolean
          sms_reminders?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_service_notes: {
        Row: {
          booking_id: string
          created_at: string
          created_by: string
          id: string
          note: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          created_by: string
          id?: string
          note: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          created_by?: string
          id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_service_notes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_vehicles: {
        Row: {
          client_id: string | null
          color: string | null
          created_at: string
          id: string
          is_default: boolean | null
          license_plate: string | null
          make: string | null
          model: string | null
          nickname: string | null
          notes: string | null
          photo_path: string | null
          service_address: string | null
          size_category: string | null
          updated_at: string
          user_id: string | null
          vehicle_type: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_default?: boolean | null
          license_plate?: string | null
          make?: string | null
          model?: string | null
          nickname?: string | null
          notes?: string | null
          photo_path?: string | null
          service_address?: string | null
          size_category?: string | null
          updated_at?: string
          user_id?: string | null
          vehicle_type: string
          year?: number | null
        }
        Update: {
          client_id?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_default?: boolean | null
          license_plate?: string | null
          make?: string | null
          model?: string | null
          nickname?: string | null
          notes?: string | null
          photo_path?: string | null
          service_address?: string | null
          size_category?: string | null
          updated_at?: string
          user_id?: string | null
          vehicle_type?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_vehicles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      featured_google_reviews: {
        Row: {
          id: boolean
          reviews: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          reviews?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          id?: boolean
          reviews?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      ghl_links: {
        Row: {
          ghl_id: string
          link_key: string
          stage_rank: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ghl_id: string
          link_key: string
          stage_rank?: number | null
          updated_at?: string
        }
        Update: {
          ghl_id?: string
          link_key?: string
          stage_rank?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      ghl_sync_config: {
        Row: {
          customer_messaging_via_ghl: boolean
          enabled: boolean
          function_url: string
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          customer_messaging_via_ghl?: boolean
          enabled?: boolean
          function_url: string
          id?: boolean
          updated_at?: string
        }
        Update: {
          customer_messaging_via_ghl?: boolean
          enabled?: boolean
          function_url?: string
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      ghl_sync_queue: {
        Row: {
          attempts: number
          booking_id: string | null
          contact_id: string | null
          created_at: string
          event_key: string
          ghl_contact_id: string | null
          ghl_opportunity_id: string | null
          id: string
          kind: string
          last_error: string | null
          lease_id: string | null
          lease_until: string | null
          membership_id: string | null
          next_attempt_at: string
          payload: NonNullable<Json>
          payment_record_id: string | null
          status: string
          synced_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          booking_id?: string | null
          contact_id?: string | null
          created_at?: string
          event_key: string
          ghl_contact_id?: string | null
          ghl_opportunity_id?: string | null
          id?: string
          kind: string
          last_error?: string | null
          lease_id?: string | null
          lease_until?: string | null
          membership_id?: string | null
          next_attempt_at?: string
          payload?: NonNullable<Json>
          payment_record_id?: string | null
          status?: string
          synced_at?: string | null
        }
        Update: {
          attempts?: number
          booking_id?: string | null
          contact_id?: string | null
          created_at?: string
          event_key?: string
          ghl_contact_id?: string | null
          ghl_opportunity_id?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          lease_id?: string | null
          lease_until?: string | null
          membership_id?: string | null
          next_attempt_at?: string
          payload?: NonNullable<Json>
          payment_record_id?: string | null
          status?: string
          synced_at?: string | null
        }
        Relationships: []
      }
      google_reviews_cache: {
        Row: {
          expires_at: string
          fetched_at: string
          google_maps_uri: string
          id: boolean
          rating: number
          reviews: NonNullable<Json>
          total_review_count: number
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          fetched_at: string
          google_maps_uri: string
          id?: boolean
          rating: number
          reviews: NonNullable<Json>
          total_review_count: number
        }
        Update: {
          expires_at?: string
          fetched_at?: string
          google_maps_uri?: string
          id?: boolean
          rating?: number
          reviews?: NonNullable<Json>
          total_review_count?: number
        }
        Relationships: []
      }
      google_reviews_refresh_state: {
        Row: {
          attempted_at: string
          id: boolean
          lease_token: string | null
          lease_until: string | null
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          id?: boolean
          lease_token?: string | null
          lease_until?: string | null
        }
        Update: {
          attempted_at?: string
          id?: boolean
          lease_token?: string | null
          lease_until?: string | null
        }
        Relationships: []
      }
      import_history: {
        Row: {
          created_at: string
          error_rows: number
          id: string
          import_type: string
          imported_by: string
          imported_rows: number
          skipped_rows: number
          total_rows: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_rows?: number
          id?: string
          import_type: string
          imported_by: string
          imported_rows?: number
          skipped_rows?: number
          total_rows?: number
        }
        Update: {
          created_at?: string
          error_rows?: number
          id?: string
          import_type?: string
          imported_by?: string
          imported_rows?: number
          skipped_rows?: number
          total_rows?: number
        }
        Relationships: []
      }
      membership_plans: {
        Row: {
          created_at: string
          description: string | null
          features: string[] | null
          frequency: string
          id: string
          is_active: boolean | null
          is_popular: boolean | null
          name: string
          price: number
          slug: string
          sort_order: number | null
          stripe_price_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          features?: string[] | null
          frequency: string
          id?: string
          is_active?: boolean | null
          is_popular?: boolean | null
          name: string
          price: number
          slug: string
          sort_order?: number | null
          stripe_price_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          features?: string[] | null
          frequency?: string
          id?: string
          is_active?: boolean | null
          is_popular?: boolean | null
          name?: string
          price?: number
          slug?: string
          sort_order?: number | null
          stripe_price_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      membership_signups: {
        Row: {
          created_at: string
          created_user_id: string | null
          email: string
          first_name: string
          id: string
          last_name: string
          membership_plan_id: string | null
          phone: string | null
          service_address: string | null
          service_city: string | null
          service_zip: string | null
          status: string
          stripe_checkout_session_id: string | null
          updated_at: string
          vehicle_make: string | null
          vehicle_model: string | null
          vehicle_type: string | null
          vehicle_year: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_user_id?: string | null
          email: string
          first_name: string
          id?: string
          last_name: string
          membership_plan_id?: string | null
          phone?: string | null
          service_address?: string | null
          service_city?: string | null
          service_zip?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          updated_at?: string
          vehicle_make?: string | null
          vehicle_model?: string | null
          vehicle_type?: string | null
          vehicle_year?: number | null
        }
        Update: {
          created_at?: string
          created_user_id?: string | null
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          membership_plan_id?: string | null
          phone?: string | null
          service_address?: string | null
          service_city?: string | null
          service_zip?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          updated_at?: string
          vehicle_make?: string | null
          vehicle_model?: string | null
          vehicle_type?: string | null
          vehicle_year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "membership_signups_membership_plan_id_fkey"
            columns: ["membership_plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_job_checklist: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          created_at: string
          id: string
          is_completed: boolean
          is_required: boolean
          item_text: string
          job_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          is_completed?: boolean
          is_required?: boolean
          item_text: string
          job_id: string
          sort_order?: number
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          is_completed?: boolean
          is_required?: boolean
          item_text?: string
          job_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "ops_job_checklist_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "ops_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_job_damage: {
        Row: {
          created_at: string
          damage_type: string
          id: string
          job_id: string
          location_note: string | null
          note: string | null
          photo_path: string | null
          recorded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          damage_type: string
          id?: string
          job_id: string
          location_note?: string | null
          note?: string | null
          photo_path?: string | null
          recorded_by?: string | null
        }
        Update: {
          created_at?: string
          damage_type?: string
          id?: string
          job_id?: string
          location_note?: string | null
          note?: string | null
          photo_path?: string | null
          recorded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ops_job_damage_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "ops_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_job_media: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          caption: string | null
          category: string | null
          created_at: string
          id: string
          job_id: string
          manager_approved: boolean
          media_type: string
          phase: string
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          caption?: string | null
          category?: string | null
          created_at?: string
          id?: string
          job_id: string
          manager_approved?: boolean
          media_type?: string
          phase: string
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          caption?: string | null
          category?: string | null
          created_at?: string
          id?: string
          job_id?: string
          manager_approved?: boolean
          media_type?: string
          phase?: string
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ops_job_media_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "ops_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_jobs: {
        Row: {
          assigned_technician_id: string | null
          booking_id: string | null
          checked_in_at: string | null
          checked_in_by: string | null
          created_at: string
          customer_concerns: string | null
          delivered_at: string | null
          fuel_level: string | null
          id: string
          job_number: string
          license_plate: string | null
          marketing_consent: boolean
          no_prior_damage: boolean
          odometer: string | null
          qc_approved_at: string | null
          qc_notes: string | null
          qc_reviewed_by: string | null
          rework_count: number
          rework_notes: string | null
          status: string
          technician_completed_at: string | null
          technician_notes: string | null
          technician_signature: string | null
          updated_at: string
          vehicle_color: string | null
          vehicle_make: string | null
          vehicle_model: string | null
          vehicle_year: number | null
        }
        ComputedFields: never
        Insert: {
          assigned_technician_id?: string | null
          booking_id?: string | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          customer_concerns?: string | null
          delivered_at?: string | null
          fuel_level?: string | null
          id?: string
          job_number?: string
          license_plate?: string | null
          marketing_consent?: boolean
          no_prior_damage?: boolean
          odometer?: string | null
          qc_approved_at?: string | null
          qc_notes?: string | null
          qc_reviewed_by?: string | null
          rework_count?: number
          rework_notes?: string | null
          status?: string
          technician_completed_at?: string | null
          technician_notes?: string | null
          technician_signature?: string | null
          updated_at?: string
          vehicle_color?: string | null
          vehicle_make?: string | null
          vehicle_model?: string | null
          vehicle_year?: number | null
        }
        Update: {
          assigned_technician_id?: string | null
          booking_id?: string | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          customer_concerns?: string | null
          delivered_at?: string | null
          fuel_level?: string | null
          id?: string
          job_number?: string
          license_plate?: string | null
          marketing_consent?: boolean
          no_prior_damage?: boolean
          odometer?: string | null
          qc_approved_at?: string | null
          qc_notes?: string | null
          qc_reviewed_by?: string | null
          rework_count?: number
          rework_notes?: string | null
          status?: string
          technician_completed_at?: string | null
          technician_notes?: string | null
          technician_signature?: string | null
          updated_at?: string
          vehicle_color?: string | null
          vehicle_make?: string | null
          vehicle_model?: string | null
          vehicle_year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ops_jobs_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_service_templates: {
        Row: {
          aftercare_instructions: string | null
          created_at: string
          created_by: string | null
          id: string
          instructions: string | null
          is_active: boolean
          required_chemicals: string[]
          required_tools: string[]
          safety_warnings: string | null
          service_id: string | null
          title: string
          training_video_url: string | null
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          aftercare_instructions?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          instructions?: string | null
          is_active?: boolean
          required_chemicals?: string[]
          required_tools?: string[]
          safety_warnings?: string | null
          service_id?: string | null
          title: string
          training_video_url?: string | null
          updated_at?: string
          version?: string
        }
        Update: {
          aftercare_instructions?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          instructions?: string | null
          is_active?: boolean
          required_chemicals?: string[]
          required_tools?: string[]
          safety_warnings?: string | null
          service_id?: string | null
          title?: string
          training_video_url?: string | null
          updated_at?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_service_templates_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_template_items: {
        Row: {
          created_at: string
          id: string
          is_required: boolean
          item_type: string
          label: string
          phase: string | null
          sort_order: number
          template_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_required?: boolean
          item_type: string
          label: string
          phase?: string | null
          sort_order?: number
          template_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_required?: boolean
          item_type?: string
          label?: string
          phase?: string | null
          sort_order?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "ops_service_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_alert_deliveries: {
        Row: {
          attempts: number
          channel: string
          event_id: string
          id: string
          last_error: string | null
          lease_id: string | null
          lease_until: string | null
          next_attempt_at: string
          provider_id: string | null
          recipient: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: string
          event_id: string
          id?: string
          last_error?: string | null
          lease_id?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          provider_id?: string | null
          recipient: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          channel?: string
          event_id?: string
          id?: string
          last_error?: string | null
          lease_id?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          provider_id?: string | null
          recipient?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_alert_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "owner_alert_events"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_alert_dispatch_config: {
        Row: {
          enabled: boolean
          function_url: string
          id: boolean
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          function_url: string
          id?: boolean
        }
        Update: {
          enabled?: boolean
          function_url?: string
          id?: boolean
        }
        Relationships: []
      }
      owner_alert_events: {
        Row: {
          booking_id: string
          content: NonNullable<Json>
          created_at: string
          event_key: string
          id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          content: NonNullable<Json>
          created_at?: string
          event_key: string
          id?: string
          kind: string
        }
        Update: {
          booking_id?: string
          content?: NonNullable<Json>
          created_at?: string
          event_key?: string
          id?: string
          kind?: string
        }
        Relationships: []
      }
      payment_records: {
        Row: {
          amount_cents: number
          booking_id: string | null
          created_at: string | null
          currency: string | null
          id: string
          membership_id: string | null
          metadata: Json | null
          payment_type: string
          receipt_url: string | null
          status: string | null
          stripe_checkout_session_id: string | null
          stripe_customer_id: string | null
          stripe_payment_intent_id: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id?: string | null
          created_at?: string | null
          currency?: string | null
          id?: string
          membership_id?: string | null
          metadata?: Json | null
          payment_type: string
          receipt_url?: string | null
          status?: string | null
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          amount_cents?: number
          booking_id?: string | null
          created_at?: string | null
          currency?: string | null
          id?: string
          membership_id?: string | null
          metadata?: Json | null
          payment_type?: string
          receipt_url?: string | null
          status?: string | null
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_records_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_records_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "customer_memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_charge_requests: {
        Row: {
          amount_cents: number
          authorization_id: string
          booking_id: string
          created_at: string
          id: string
          receipt_url: string | null
          requested_by: string
          service_amount_cents: number
          status: string
          stripe_payment_intent_id: string | null
          stripe_payment_method_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          authorization_id: string
          booking_id: string
          created_at?: string
          id?: string
          receipt_url?: string | null
          requested_by: string
          service_amount_cents: number
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_payment_method_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          authorization_id?: string
          booking_id?: string
          created_at?: string
          id?: string
          receipt_url?: string | null
          requested_by?: string
          service_amount_cents?: number
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_payment_method_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_charge_requests_authorization_id_fkey"
            columns: ["authorization_id"]
            isOneToOne: false
            referencedRelation: "card_authorizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_charge_requests_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_reminder_deliveries: {
        Row: {
          booking_id: string
          channel: string
          created_at: string
          id: string
          reminder_type: string
          scheduled_date: string
          scheduled_time: string
          status: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          channel: string
          created_at?: string
          id?: string
          reminder_type: string
          scheduled_date: string
          scheduled_time: string
          status?: string
        }
        Update: {
          booking_id?: string
          channel?: string
          created_at?: string
          id?: string
          reminder_type?: string
          scheduled_date?: string
          scheduled_time?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_reminder_deliveries_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_scheduler_credentials: {
        Row: {
          id: boolean
          token: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          token?: string
        }
        Update: {
          id?: boolean
          token?: string
        }
        Relationships: []
      }
      product_costs: {
        Row: {
          item_id: string
          item_type: string
          product_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          item_type: string
          product_cost: number
          updated_at?: string
        }
        Update: {
          item_id?: string
          item_type?: string
          product_cost?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          calendar_token: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          stripe_customer_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calendar_token?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          stripe_customer_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          calendar_token?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          stripe_customer_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quote_internal_notes: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string
          quote_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note: string
          quote_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
          quote_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_internal_notes_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: true
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_photos: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          quote_id: string
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          quote_id: string
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          quote_id?: string
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_photos_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          booking_id: string | null
          client_id: string | null
          created_at: string
          customer_notes: string | null
          deposit_amount: number | null
          deposit_required: boolean | null
          estimated_hours: number | null
          expires_at: string | null
          guest_email: string | null
          guest_name: string | null
          guest_phone: string | null
          id: string
          quoted_at: string | null
          quoted_price: number | null
          service_address: string | null
          service_city: string | null
          service_state: string | null
          service_type: string
          service_zip: string | null
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          updated_at: string
          user_id: string | null
          vehicle_details: string | null
          vehicle_length: string | null
          vehicle_make: string | null
          vehicle_model: string | null
          vehicle_year: number | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          client_id?: string | null
          created_at?: string
          customer_notes?: string | null
          deposit_amount?: number | null
          deposit_required?: boolean | null
          estimated_hours?: number | null
          expires_at?: string | null
          guest_email?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          id?: string
          quoted_at?: string | null
          quoted_price?: number | null
          service_address?: string | null
          service_city?: string | null
          service_state?: string | null
          service_type: string
          service_zip?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
          user_id?: string | null
          vehicle_details?: string | null
          vehicle_length?: string | null
          vehicle_make?: string | null
          vehicle_model?: string | null
          vehicle_year?: number | null
        }
        Update: {
          booking_id?: string | null
          client_id?: string | null
          created_at?: string
          customer_notes?: string | null
          deposit_amount?: number | null
          deposit_required?: boolean | null
          estimated_hours?: number | null
          expires_at?: string | null
          guest_email?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          id?: string
          quoted_at?: string | null
          quoted_price?: number | null
          service_address?: string | null
          service_city?: string | null
          service_state?: string | null
          service_type?: string
          service_zip?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
          user_id?: string | null
          vehicle_details?: string | null
          vehicle_length?: string | null
          vehicle_make?: string | null
          vehicle_model?: string | null
          vehicle_year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_rewards: {
        Row: {
          created_at: string
          id: string
          is_redeemed: boolean
          redeemed_at: string | null
          redeemed_booking_id: string | null
          referred_booking_id: string | null
          referrer_id: string
          reward_amount: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_redeemed?: boolean
          redeemed_at?: string | null
          redeemed_booking_id?: string | null
          referred_booking_id?: string | null
          referrer_id: string
          reward_amount?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_redeemed?: boolean
          redeemed_at?: string | null
          redeemed_booking_id?: string | null
          referred_booking_id?: string | null
          referrer_id?: string
          reward_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "referral_rewards_redeemed_booking_id_fkey"
            columns: ["redeemed_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_rewards_referred_booking_id_fkey"
            columns: ["referred_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      service_add_ons: {
        Row: {
          created_at: string
          description: string | null
          duration_minutes: number | null
          id: string
          is_active: boolean | null
          name: string
          price: number
          service_id: string | null
          stripe_price_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          id?: string
          is_active?: boolean | null
          name: string
          price: number
          service_id?: string | null
          stripe_price_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          id?: string
          is_active?: boolean | null
          name?: string
          price?: number
          service_id?: string | null
          stripe_price_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_add_ons_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      service_packages: {
        Row: {
          created_at: string | null
          description: string | null
          duration_estimate: string | null
          id: string
          is_active: boolean | null
          is_popular: boolean | null
          name: string
          price: number
          service_id: string | null
          slug: string
          sort_order: number | null
          stripe_price_id: string | null
          updated_at: string | null
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          duration_estimate?: string | null
          id?: string
          is_active?: boolean | null
          is_popular?: boolean | null
          name: string
          price: number
          service_id?: string | null
          slug: string
          sort_order?: number | null
          stripe_price_id?: string | null
          updated_at?: string | null
          vehicle_type: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          duration_estimate?: string | null
          id?: string
          is_active?: boolean | null
          is_popular?: boolean | null
          name?: string
          price?: number
          service_id?: string | null
          slug?: string
          sort_order?: number | null
          stripe_price_id?: string | null
          updated_at?: string | null
          vehicle_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_packages_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          base_price: number
          category: string
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean | null
          name: string
          slug: string
          sort_order: number | null
          updated_at: string
          vehicle_types: string[] | null
        }
        ComputedFields: never
        Insert: {
          base_price: number
          category: string
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean | null
          name: string
          slug: string
          sort_order?: number | null
          updated_at?: string
          vehicle_types?: string[] | null
        }
        Update: {
          base_price?: number
          category?: string
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean | null
          name?: string
          slug?: string
          sort_order?: number | null
          updated_at?: string
          vehicle_types?: string[] | null
        }
        Relationships: []
      }
      sms_messages: {
        Row: {
          body: string
          booking_id: string | null
          created_at: string
          direction: string
          from_number: string
          id: string
          message_sid: string | null
          status: string | null
          to_number: string
        }
        ComputedFields: never
        Insert: {
          body: string
          booking_id?: string | null
          created_at?: string
          direction: string
          from_number: string
          id?: string
          message_sid?: string | null
          status?: string | null
          to_number: string
        }
        Update: {
          body?: string
          booking_id?: string | null
          created_at?: string
          direction?: string
          from_number?: string
          id?: string
          message_sid?: string | null
          status?: string | null
          to_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_opt_outs: {
        Row: {
          opted_out_at: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          opted_out_at?: string
          phone: string
        }
        Update: {
          opted_out_at?: string
          phone?: string
        }
        Relationships: []
      }
      stripe_prices: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          package_name: string
          price_cents: number
          service_type: string
          stripe_price_id: string
          stripe_product_id: string
          updated_at: string | null
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          package_name: string
          price_cents: number
          service_type: string
          stripe_price_id: string
          stripe_product_id: string
          updated_at?: string | null
          vehicle_type: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          package_name?: string
          price_cents?: number
          service_type?: string
          stripe_price_id?: string
          stripe_product_id?: string
          updated_at?: string | null
          vehicle_type?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      team_messages: {
        Row: {
          created_at: string
          id: string
          is_admin: boolean
          message: string
          sender_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_admin?: boolean
          message: string
          sender_name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_admin?: boolean
          message?: string
          sender_name?: string
          user_id?: string
        }
        Relationships: []
      }
      time_slots: {
        Row: {
          created_at: string
          current_bookings: number | null
          id: string
          is_available: boolean | null
          max_bookings: number | null
          slot_date: string
          slot_time: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_bookings?: number | null
          id?: string
          is_available?: boolean | null
          max_bookings?: number | null
          slot_date: string
          slot_time: string
        }
        Update: {
          created_at?: string
          current_bookings?: number | null
          id?: string
          is_available?: boolean | null
          max_bookings?: number | null
          slot_date?: string
          slot_time?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      worker_locations: {
        Row: {
          accuracy: number | null
          id: string
          lat: number
          lng: number
          recorded_at: string
          shift_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          id?: string
          lat: number
          lng: number
          recorded_at?: string
          shift_id?: string | null
          user_id: string
        }
        Update: {
          accuracy?: number | null
          id?: string
          lat?: number
          lng?: number
          recorded_at?: string
          shift_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_locations_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "worker_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_notifications: {
        Row: {
          body: string
          booking_id: string | null
          created_at: string
          id: string
          is_read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          booking_id?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          body?: string
          booking_id?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_notifications_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_profiles: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          location_consent_at: string | null
          location_tracking_enabled: boolean
          pay_rate: number
          pay_type: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          location_consent_at?: string | null
          location_tracking_enabled?: boolean
          pay_rate?: number
          pay_type?: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          location_consent_at?: string | null
          location_tracking_enabled?: boolean
          pay_rate?: number
          pay_type?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      worker_shifts: {
        Row: {
          approval_note: string | null
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          clock_in_accuracy: number | null
          clock_in_at: string
          clock_in_lat: number | null
          clock_in_lng: number | null
          clock_out_accuracy: number | null
          clock_out_at: string | null
          clock_out_lat: number | null
          clock_out_lng: number | null
          created_at: string
          id: string
          notes: string | null
          total_minutes: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_note?: string | null
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          clock_in_accuracy?: number | null
          clock_in_at?: string
          clock_in_lat?: number | null
          clock_in_lng?: number | null
          clock_out_accuracy?: number | null
          clock_out_at?: string | null
          clock_out_lat?: number | null
          clock_out_lng?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          total_minutes?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approval_note?: string | null
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          clock_in_accuracy?: number | null
          clock_in_at?: string
          clock_in_lat?: number | null
          clock_in_lng?: number | null
          clock_out_accuracy?: number | null
          clock_out_at?: string | null
          clock_out_lat?: number | null
          clock_out_lng?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          total_minutes?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      worker_tips: {
        Row: {
          amount: number
          booking_id: string | null
          created_at: string
          id: string
          note: string | null
          payment_type: string
          tip_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          payment_type?: string
          tip_date?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          booking_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          payment_type?: string
          tip_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_tips_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      begin_owner_alert_send: {
        Args: { _id: string; _lease_id: string }
        Returns: boolean
      }
      claim_ghl_sync: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          booking_id: string | null
          contact_id: string | null
          created_at: string
          event_key: string
          ghl_contact_id: string | null
          ghl_opportunity_id: string | null
          id: string
          kind: string
          last_error: string | null
          lease_id: string | null
          lease_until: string | null
          membership_id: string | null
          next_attempt_at: string
          payload: NonNullable<Json>
          payment_record_id: string | null
          status: string
          synced_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "ghl_sync_queue"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_google_reviews_refresh: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      claim_google_reviews_refresh_lease: {
        Args: { force_refresh?: boolean }
        Returns: string
      }
      claim_owner_alert_deliveries: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          booking_id: string
          channel: string
          content: Json
          event_id: string
          id: string
          kind: string
          lease_id: string
          recipient: string
        }[]
      }
      commit_owner_appointment_change: {
        Args: {
          _booking_id: string
          _content: Json
          _email_recipients: string[]
          _expected_date: string
          _expected_status: string
          _expected_time: string
          _expected_updated_at: string
          _kind: string
          _manage_token: string
          _new_date: string
          _new_time: string
          _notes: string
          _sms_recipients: string[]
          _user_id: string
        }
        Returns: Json
      }
      finish_ghl_sync: {
        Args: {
          _contact: string
          _error: string
          _id: string
          _lease_id: string
          _opportunity: string
          _outcome: string
          _retry_after_seconds?: number
        }
        Returns: boolean
      }
      finish_google_reviews_refresh: {
        Args: { claim_token: string; snapshot: Json }
        Returns: boolean
      }
      finish_owner_alert_send: {
        Args: {
          _error: string
          _id: string
          _lease_id: string
          _outcome: string
          _provider_id: string
        }
        Returns: boolean
      }
      generate_booking_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_calendar_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_booking_capacity: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_day_bookings: {
        Args: { _date: string }
        Returns: {
          duration_minutes: number
          scheduled_time: string
        }[]
      }
      get_full_start_times: {
        Args: { _date: string; _duration_minutes: number }
        Returns: {
          start_minutes: number
        }[]
      }
      ghl_enqueue: {
        Args: {
          _booking: string
          _contact: string
          _key: string
          _kind: string
          _membership: string
          _payload: Json
          _payment: string
        }
        Returns: undefined
      }
      ghl_retry_failed: { Args: Record<PropertyKey, never>; Returns: number }
      ghl_set_config: {
        Args: { _customer_messaging_via_ghl: boolean; _enabled: boolean }
        Returns: undefined
      }
      ghl_sync_status: { Args: Record<PropertyKey, never>; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_known_sms_recipient: { Args: { _phone: string }; Returns: boolean }
      is_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_marketing: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_ops_employee: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      next_ops_job_number: { Args: Record<PropertyKey, never>; Returns: string }
      portal_booking_balance: { Args: { _booking_id: string }; Returns: Json }
      release_google_reviews_refresh: {
        Args: { claim_token: string }
        Returns: undefined
      }
      settle_portal_charge: {
        Args: {
          _amount: number
          _currency: string
          _customer_id: string
          _intent_id: string
          _receipt: string
          _request_id: string
          _status: string
        }
        Returns: undefined
      }
      tick_ghl_sync: { Args: Record<PropertyKey, never>; Returns: undefined }
      tick_owner_alert_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      valid_featured_google_reviews: { Args: { items: Json }; Returns: boolean }
      validate_referral_code: {
        Args: { code_input: string }
        Returns: {
          is_valid: boolean
          referrer_user_id: string
        }[]
      }
      wake_ghl_sync: { Args: Record<PropertyKey, never>; Returns: undefined }
      wake_owner_alert_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "customer" | "staff" | "manager" | "marketing"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "customer", "staff", "manager", "marketing"],
    },
  },
} as const
