/* File generato da scripts/genera-tipi.mjs — non modificare a mano. */
/* Esegui `npm run tipi` dopo ogni modifica a supabase/migrations. */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      organizations: {
        Row: {
        id: string
        name: string
        slug: string
        logo_url: string | null
        quote_color: string
        reply_email: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        name: string
        slug: string
        logo_url?: string | null
        quote_color?: string
        reply_email?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        name?: string | null
        slug?: string | null
        logo_url?: string | null
        quote_color?: string | null
        reply_email?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      memberships: {
        Row: {
        id: string
        organization_id: string
        user_id: string
        role: 'owner' | 'member'
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        user_id: string
        role?: 'owner' | 'member'
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        user_id?: string | null
        role?: 'owner' | 'member' | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      customers: {
        Row: {
        id: string
        organization_id: string
        name: string
        vat: string | null
        email: string | null
        domain: string | null
        phone: string | null
        address: string | null
        notes: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        name: string
        vat?: string | null
        email?: string | null
        domain?: string | null
        phone?: string | null
        address?: string | null
        notes?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        name?: string | null
        vat?: string | null
        email?: string | null
        domain?: string | null
        phone?: string | null
        address?: string | null
        notes?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      products: {
        Row: {
        id: string
        organization_id: string
        sku: string
        name: string
        description: string | null
        uom: string
        attributes: Json
        variants: Json
        active: boolean
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        sku: string
        name: string
        description?: string | null
        uom?: string
        attributes?: Json
        variants?: Json
        active?: boolean
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        sku?: string | null
        name?: string | null
        description?: string | null
        uom?: string | null
        attributes?: Json | null
        variants?: Json | null
        active?: boolean | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      price_entries: {
        Row: {
        id: string
        organization_id: string
        product_id: string
        unit_price_cents: number
        min_qty: number
        valid_from: string
        valid_to: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        product_id: string
        unit_price_cents: number
        min_qty?: number
        valid_from?: string
        valid_to?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        product_id?: string | null
        unit_price_cents?: number | null
        min_qty?: number | null
        valid_from?: string | null
        valid_to?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      pricing_rules: {
        Row: {
        id: string
        organization_id: string
        type: 'customer_discount' | 'volume_tier' | 'shipping' | 'lead_time' | 'surcharge' | 'margin_floor'
        params: Json
        priority: number
        active: boolean
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        type: 'customer_discount' | 'volume_tier' | 'shipping' | 'lead_time' | 'surcharge' | 'margin_floor'
        params?: Json
        priority?: number
        active?: boolean
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        type?: 'customer_discount' | 'volume_tier' | 'shipping' | 'lead_time' | 'surcharge' | 'margin_floor' | null
        params?: Json | null
        priority?: number | null
        active?: boolean | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      commercial_terms: {
        Row: {
        id: string
        organization_id: string
        payment_terms: string | null
        validity_days: number
        delivery_terms: string | null
        notes_legal: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        payment_terms?: string | null
        validity_days?: number
        delivery_terms?: string | null
        notes_legal?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        payment_terms?: string | null
        validity_days?: number | null
        delivery_terms?: string | null
        notes_legal?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      requests: {
        Row: {
        id: string
        organization_id: string
        source: 'email' | 'upload' | 'form'
        raw: Json
        files: Json
        status: 'new' | 'extracting' | 'extracted' | 'needs_info' | 'processed' | 'archived'
        customer_id: string | null
        received_at: string
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        source: 'email' | 'upload' | 'form'
        raw?: Json
        files?: Json
        status?: 'new' | 'extracting' | 'extracted' | 'needs_info' | 'processed' | 'archived'
        customer_id?: string | null
        received_at?: string
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        source?: 'email' | 'upload' | 'form' | null
        raw?: Json | null
        files?: Json | null
        status?: 'new' | 'extracting' | 'extracted' | 'needs_info' | 'processed' | 'archived' | null
        customer_id?: string | null
        received_at?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      opportunities: {
        Row: {
        id: string
        organization_id: string
        request_id: string | null
        customer_id: string | null
        stage: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost'
        value_cents: number
        owner_id: string | null
        lost_reason: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        request_id?: string | null
        customer_id?: string | null
        stage?: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost'
        value_cents?: number
        owner_id?: string | null
        lost_reason?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        request_id?: string | null
        customer_id?: string | null
        stage?: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost' | null
        value_cents?: number | null
        owner_id?: string | null
        lost_reason?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      quotes: {
        Row: {
        id: string
        organization_id: string
        opportunity_id: string
        version: number
        status: 'draft' | 'approved' | 'sent' | 'accepted' | 'rejected' | 'expired'
        traffic_light: 'green' | 'yellow' | 'red'
        subtotal_cents: number
        vat_cents: number
        total_cents: number
        margin_bps: number | null
        valid_until: string | null
        approved_by: string | null
        approved_at: string | null
        sent_at: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        opportunity_id: string
        version?: number
        status?: 'draft' | 'approved' | 'sent' | 'accepted' | 'rejected' | 'expired'
        traffic_light?: 'green' | 'yellow' | 'red'
        subtotal_cents?: number
        vat_cents?: number
        total_cents?: number
        margin_bps?: number | null
        valid_until?: string | null
        approved_by?: string | null
        approved_at?: string | null
        sent_at?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        opportunity_id?: string | null
        version?: number | null
        status?: 'draft' | 'approved' | 'sent' | 'accepted' | 'rejected' | 'expired' | null
        traffic_light?: 'green' | 'yellow' | 'red' | null
        subtotal_cents?: number | null
        vat_cents?: number | null
        total_cents?: number | null
        margin_bps?: number | null
        valid_until?: string | null
        approved_by?: string | null
        approved_at?: string | null
        sent_at?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      quote_lines: {
        Row: {
        id: string
        organization_id: string
        quote_id: string
        product_id: string | null
        description: string
        qty: number
        unit_price_cents: number
        line_total_cents: number
        cost_cents: number | null
        source: Json
        confidence: number | null
        position: number
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        quote_id: string
        product_id?: string | null
        description: string
        qty: number
        unit_price_cents: number
        line_total_cents: number
        cost_cents?: number | null
        source?: Json
        confidence?: number | null
        position?: number
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        quote_id?: string | null
        product_id?: string | null
        description?: string | null
        qty?: number | null
        unit_price_cents?: number | null
        line_total_cents?: number | null
        cost_cents?: number | null
        source?: Json | null
        confidence?: number | null
        position?: number | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
        id: string
        organization_id: string
        quote_id: string | null
        request_id: string | null
        direction: 'inbound' | 'outbound'
        channel: 'email' | 'form' | 'note'
        subject: string | null
        body: string | null
        thread_id: string | null
        sent_at: string
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        quote_id?: string | null
        request_id?: string | null
        direction: 'inbound' | 'outbound'
        channel?: 'email' | 'form' | 'note'
        subject?: string | null
        body?: string | null
        thread_id?: string | null
        sent_at?: string
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        quote_id?: string | null
        request_id?: string | null
        direction?: 'inbound' | 'outbound' | null
        channel?: 'email' | 'form' | 'note' | null
        subject?: string | null
        body?: string | null
        thread_id?: string | null
        sent_at?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      followups: {
        Row: {
        id: string
        organization_id: string
        quote_id: string
        due_at: string
        draft_body: string | null
        status: 'pending' | 'approved' | 'sent' | 'skipped'
        created_at: string
        updated_at: string
        sent_at: string | null
        created_by_autopilot: boolean
        }
        Insert: {
        id?: string
        organization_id: string
        quote_id: string
        due_at: string
        draft_body?: string | null
        status?: 'pending' | 'approved' | 'sent' | 'skipped'
        created_at?: string
        updated_at?: string
        sent_at?: string | null
        created_by_autopilot?: boolean
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        quote_id?: string | null
        due_at?: string | null
        draft_body?: string | null
        status?: 'pending' | 'approved' | 'sent' | 'skipped' | null
        created_at?: string | null
        updated_at?: string | null
        sent_at?: string | null
        created_by_autopilot?: boolean | null
        }
        Relationships: []
      }
      settings: {
        Row: {
        id: string
        organization_id: string
        autopilot: Json
        followup_days: number[]
        business_hours: Json
        created_at: string
        updated_at: string
        retention_months: number | null
        stage_automation: Json
        confidence_threshold: number
        stale_days: number
        }
        Insert: {
        id?: string
        organization_id: string
        autopilot?: Json
        followup_days?: number[]
        business_hours?: Json
        created_at?: string
        updated_at?: string
        retention_months?: number | null
        stage_automation?: Json
        confidence_threshold?: number
        stale_days?: number
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        autopilot?: Json | null
        followup_days?: number[] | null
        business_hours?: Json | null
        created_at?: string | null
        updated_at?: string | null
        retention_months?: number | null
        stage_automation?: Json | null
        confidence_threshold?: number | null
        stale_days?: number | null
        }
        Relationships: []
      }
      audit_log: {
        Row: {
        id: string
        organization_id: string
        actor: string | null
        action: string
        entity: string
        entity_id: string | null
        diff: Json
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        actor?: string | null
        action: string
        entity: string
        entity_id?: string | null
        diff?: Json
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        actor?: string | null
        action?: string | null
        entity?: string | null
        entity_id?: string | null
        diff?: Json | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      eval_cases: {
        Row: {
        id: string
        organization_id: string
        input: Json
        expected: Json
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        input: Json
        expected: Json
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        input?: Json | null
        expected?: Json | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      mail_accounts: {
        Row: {
        id: string
        organization_id: string
        user_id: string
        provider: 'gmail' | 'graph' | 'imap'
        email: string
        tokens_encrypted: string
        scopes: string[]
        status: string
        sync_cursor: string | null
        last_sync_at: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        user_id: string
        provider: 'gmail' | 'graph' | 'imap'
        email: string
        tokens_encrypted: string
        scopes?: string[]
        status?: string
        sync_cursor?: string | null
        last_sync_at?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        user_id?: string | null
        provider?: 'gmail' | 'graph' | 'imap' | null
        email?: string | null
        tokens_encrypted?: string | null
        scopes?: string[] | null
        status?: string | null
        sync_cursor?: string | null
        last_sync_at?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      mail_messages: {
        Row: {
        id: string
        organization_id: string
        mail_account_id: string
        provider_message_id: string
        thread_id: string
        direction: 'inbound' | 'outbound'
        from_email: string | null
        from_name: string | null
        to_emails: string[]
        subject: string | null
        body_text: string | null
        attachments: Json
        received_at: string
        is_request: boolean
        linked_request_id: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        mail_account_id: string
        provider_message_id: string
        thread_id: string
        direction: 'inbound' | 'outbound'
        from_email?: string | null
        from_name?: string | null
        to_emails?: string[]
        subject?: string | null
        body_text?: string | null
        attachments?: Json
        received_at: string
        is_request?: boolean
        linked_request_id?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        mail_account_id?: string | null
        provider_message_id?: string | null
        thread_id?: string | null
        direction?: 'inbound' | 'outbound' | null
        from_email?: string | null
        from_name?: string | null
        to_emails?: string[] | null
        subject?: string | null
        body_text?: string | null
        attachments?: Json | null
        received_at?: string | null
        is_request?: boolean | null
        linked_request_id?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      email_drafts: {
        Row: {
        id: string
        organization_id: string
        quote_id: string
        mail_account_id: string | null
        to_emails: string[]
        cc_emails: string[]
        bcc_emails: string[]
        subject: string | null
        body: string | null
        attachments: Json
        status: 'draft' | 'sent'
        provider_draft_id: string | null
        thread_id: string | null
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        quote_id: string
        mail_account_id?: string | null
        to_emails?: string[]
        cc_emails?: string[]
        bcc_emails?: string[]
        subject?: string | null
        body?: string | null
        attachments?: Json
        status?: 'draft' | 'sent'
        provider_draft_id?: string | null
        thread_id?: string | null
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        quote_id?: string | null
        mail_account_id?: string | null
        to_emails?: string[] | null
        cc_emails?: string[] | null
        bcc_emails?: string[] | null
        subject?: string | null
        body?: string | null
        attachments?: Json | null
        status?: 'draft' | 'sent' | null
        provider_draft_id?: string | null
        thread_id?: string | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
        id: string
        organization_id: string
        user_id: string
        role: string
        content: string
        strumenti: Json
        created_at: string
        conversation_id: string | null
        }
        Insert: {
        id?: string
        organization_id: string
        user_id: string
        role: string
        content: string
        strumenti?: Json
        created_at?: string
        conversation_id?: string | null
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        user_id?: string | null
        role?: string | null
        content?: string | null
        strumenti?: Json | null
        created_at?: string | null
        conversation_id?: string | null
        }
        Relationships: []
      }
      eval_runs: {
        Row: {
        id: string
        organization_id: string | null
        prompt_version: string
        casi: number
        metriche: Json
        superate: boolean
        created_at: string
        }
        Insert: {
        id?: string
        organization_id?: string | null
        prompt_version?: string
        casi?: number
        metriche?: Json
        superate?: boolean
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        prompt_version?: string | null
        casi?: number | null
        metriche?: Json | null
        superate?: boolean | null
        created_at?: string | null
        }
        Relationships: []
      }
      conversations: {
        Row: {
        id: string
        organization_id: string
        user_id: string
        title: string
        pinned: boolean
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        user_id: string
        title?: string
        pinned?: boolean
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        user_id?: string | null
        title?: string | null
        pinned?: boolean | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      opportunity_moves: {
        Row: {
        id: string
        organization_id: string
        opportunity_id: string
        da_stage: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost' | null
        a_stage: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost'
        motivo: string
        fonte: string
        confidenza: number | null
        automatico: boolean
        annullata: boolean
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        opportunity_id: string
        da_stage?: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost' | null
        a_stage: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost'
        motivo?: string
        fonte?: string
        confidenza?: number | null
        automatico?: boolean
        annullata?: boolean
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        opportunity_id?: string | null
        da_stage?: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost' | null
        a_stage?: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost' | null
        motivo?: string | null
        fonte?: string | null
        confidenza?: number | null
        automatico?: boolean | null
        annullata?: boolean | null
        created_at?: string | null
        }
        Relationships: []
      }
      price_list_versions: {
        Row: {
        id: string
        organization_id: string
        source_name: string
        product_count: number
        snapshot: Json
        note: string | null
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        source_name?: string
        product_count?: number
        snapshot?: Json
        note?: string | null
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        source_name?: string | null
        product_count?: number | null
        snapshot?: Json | null
        note?: string | null
        created_at?: string | null
        }
        Relationships: []
      }
      import_maps: {
        Row: {
        id: string
        organization_id: string
        supplier: string
        mapping: Json
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        supplier?: string
        mapping?: Json
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        supplier?: string | null
        mapping?: Json | null
        created_at?: string | null
        }
        Relationships: []
      }
      sequences: {
        Row: {
        id: string
        organization_id: string
        name: string
        active: boolean
        approval_mode: string
        daily_limit: number
        created_at: string
        updated_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        name: string
        active?: boolean
        approval_mode?: string
        daily_limit?: number
        created_at?: string
        updated_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        name?: string | null
        active?: boolean | null
        approval_mode?: string | null
        daily_limit?: number | null
        created_at?: string | null
        updated_at?: string | null
        }
        Relationships: []
      }
      sequence_steps: {
        Row: {
        id: string
        sequence_id: string
        position: number
        delay_days: number
        subject: string | null
        body: string
        created_at: string
        }
        Insert: {
        id?: string
        sequence_id: string
        position?: number
        delay_days?: number
        subject?: string | null
        body?: string
        created_at?: string
        }
        Update: {
        id?: string | null
        sequence_id?: string | null
        position?: number | null
        delay_days?: number | null
        subject?: string | null
        body?: string | null
        created_at?: string | null
        }
        Relationships: []
      }
      sequence_enrollments: {
        Row: {
        id: string
        organization_id: string
        sequence_id: string
        quote_id: string
        step: number
        status: string
        next_at: string | null
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        sequence_id: string
        quote_id: string
        step?: number
        status?: string
        next_at?: string | null
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        sequence_id?: string | null
        quote_id?: string | null
        step?: number | null
        status?: string | null
        next_at?: string | null
        created_at?: string | null
        }
        Relationships: []
      }
      quote_documents: {
        Row: {
        quote_id: string
        organization_id: string
        document: Json
        updated_at: string
        }
        Insert: {
        quote_id: string
        organization_id: string
        document?: Json
        updated_at?: string
        }
        Update: {
        quote_id?: string | null
        organization_id?: string | null
        document?: Json | null
        updated_at?: string | null
        }
        Relationships: []
      }
      quote_options: {
        Row: {
        id: string
        organization_id: string
        quote_id: string
        livello: string
        nome: string
        perche: string
        righe: Json
        total_cents: number
        margin_bps: number | null
        attiva: boolean
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        quote_id: string
        livello: string
        nome?: string
        perche?: string
        righe?: Json
        total_cents?: number
        margin_bps?: number | null
        attiva?: boolean
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        quote_id?: string | null
        livello?: string | null
        nome?: string | null
        perche?: string | null
        righe?: Json | null
        total_cents?: number | null
        margin_bps?: number | null
        attiva?: boolean | null
        created_at?: string | null
        }
        Relationships: []
      }
      public_quote_links: {
        Row: {
        id: string
        organization_id: string
        quote_id: string
        token: string
        expires_at: string | null
        revoked_at: string | null
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        quote_id: string
        token: string
        expires_at?: string | null
        revoked_at?: string | null
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        quote_id?: string | null
        token?: string | null
        expires_at?: string | null
        revoked_at?: string | null
        created_at?: string | null
        }
        Relationships: []
      }
      public_quote_events: {
        Row: {
        id: string
        organization_id: string
        link_id: string
        tipo: string
        opzione: string | null
        nome: string | null
        testo: string | null
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        link_id: string
        tipo: string
        opzione?: string | null
        nome?: string | null
        testo?: string | null
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        link_id?: string | null
        tipo?: string | null
        opzione?: string | null
        nome?: string | null
        testo?: string | null
        created_at?: string | null
        }
        Relationships: []
      }
      correction_events: {
        Row: {
        id: string
        organization_id: string
        user_id: string | null
        entita: string
        entita_id: string | null
        campo: string
        prima: string | null
        dopo: string | null
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        user_id?: string | null
        entita: string
        entita_id?: string | null
        campo: string
        prima?: string | null
        dopo?: string | null
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        user_id?: string | null
        entita?: string | null
        entita_id?: string | null
        campo?: string | null
        prima?: string | null
        dopo?: string | null
        created_at?: string | null
        }
        Relationships: []
      }
      learning_proposals: {
        Row: {
        id: string
        organization_id: string
        tipo: string
        descrizione: string
        payload: Json
        esempi: Json
        occorrenze: number
        stato: string
        snooze_until: string | null
        created_at: string
        }
        Insert: {
        id?: string
        organization_id: string
        tipo: string
        descrizione: string
        payload?: Json
        esempi?: Json
        occorrenze?: number
        stato?: string
        snooze_until?: string | null
        created_at?: string
        }
        Update: {
        id?: string | null
        organization_id?: string | null
        tipo?: string | null
        descrizione?: string | null
        payload?: Json | null
        esempi?: Json | null
        occorrenze?: number | null
        stato?: string | null
        snooze_until?: string | null
        created_at?: string | null
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      set_updated_at: { Args: {  }; Returns: null }
      is_org_member: { Args: { org: string }; Returns: boolean }
      is_org_owner: { Args: { org: string }; Returns: boolean }
      org_ha_membri: { Args: { org: string }; Returns: boolean }
      riepilogo_home: { Args: { p_org: string }; Returns: Json }
    }
    Enums: {
      membership_role: 'owner' | 'member'
      request_source: 'email' | 'upload' | 'form'
      request_status: 'new' | 'extracting' | 'extracted' | 'needs_info' | 'processed' | 'archived'
      opportunity_stage: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost'
      quote_status: 'draft' | 'approved' | 'sent' | 'accepted' | 'rejected' | 'expired'
      traffic_light: 'green' | 'yellow' | 'red'
      followup_status: 'pending' | 'approved' | 'sent' | 'skipped'
      pricing_rule_type: 'customer_discount' | 'volume_tier' | 'shipping' | 'lead_time' | 'surcharge' | 'margin_floor'
      message_direction: 'inbound' | 'outbound'
      message_channel: 'email' | 'form' | 'note'
      mail_provider: 'gmail' | 'graph' | 'imap'
      mail_direction: 'inbound' | 'outbound'
      draft_status: 'draft' | 'sent'
    }
    CompositeTypes: Record<string, never>
  }
}

export type Tabelle = keyof Database['public']['Tables']
export type Riga<T extends Tabelle> = Database['public']['Tables'][T]['Row']
export type Inserimento<T extends Tabelle> = Database['public']['Tables'][T]['Insert']
export type Aggiornamento<T extends Tabelle> = Database['public']['Tables'][T]['Update']
