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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      chats: {
        Row: {
          created_at: string
          id: string
          kind: string
          pinned: boolean
          summarized_count: number
          summary: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          pinned?: boolean
          summarized_count?: number
          summary?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          pinned?: boolean
          summarized_count?: number
          summary?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_usage: {
        Row: {
          message_count: number
          updated_at: string
          usage_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          message_count?: number
          updated_at?: string
          usage_date?: string
          user_id: string
        }
        Update: {
          message_count?: number
          updated_at?: string
          usage_date?: string
          user_id?: string
        }
        Relationships: []
      }
      gemini_usage: {
        Row: {
          api_calls: number
          cost_estimate_inr: number
          created_at: string
          id: string
          input_tokens: number
          is_guest: boolean
          mode: string
          model: string
          output_tokens: number
          purpose: string
          source: string
          success: boolean
          thinking_tokens: number
          total_tokens: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          api_calls?: number
          cost_estimate_inr?: number
          created_at?: string
          id?: string
          input_tokens?: number
          is_guest?: boolean
          mode?: string
          model: string
          output_tokens?: number
          purpose?: string
          source?: string
          success?: boolean
          thinking_tokens?: number
          total_tokens?: number
          user_id?: string | null
        }
        Update: {
          api_calls?: number
          cost_estimate_inr?: number
          created_at?: string
          id?: string
          input_tokens?: number
          is_guest?: boolean
          mode?: string
          model?: string
          output_tokens?: number
          purpose?: string
          source?: string
          success?: boolean
          thinking_tokens?: number
          total_tokens?: number
          user_id?: string | null
        }
        Relationships: []
      }
      guest_messages: {
        Row: {
          content: string
          created_at: string
          guest_session_id: string
          id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          guest_session_id: string
          id?: string
          role: string
        }
        Update: {
          content?: string
          created_at?: string
          guest_session_id?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_messages_guest_session_id_fkey"
            columns: ["guest_session_id"]
            isOneToOne: false
            referencedRelation: "guest_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_sessions: {
        Row: {
          created_at: string
          guest_id: string
          id: string
          ip_hint: string | null
          message_count: number
          name: string
          updated_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guest_id: string
          id?: string
          ip_hint?: string | null
          message_count?: number
          name: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          guest_id?: string
          id?: string
          ip_hint?: string | null
          message_count?: number
          name?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      guest_trial_daily: {
        Row: {
          usage_date: string
          used: number
        }
        ComputedFields: never
        Insert: {
          usage_date: string
          used?: number
        }
        Update: {
          usage_date?: string
          used?: number
        }
        Relationships: []
      }
      image_usage: {
        Row: {
          period_start: string
          updated_at: string
          used: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          period_start?: string
          updated_at?: string
          used?: number
          user_id: string
        }
        Update: {
          period_start?: string
          updated_at?: string
          used?: number
          user_id?: string
        }
        Relationships: []
      }
      manipuri_corrections: {
        Row: {
          chat_id: string | null
          corrected_text: string
          created_at: string
          id: string
          language: string | null
          message_id: string | null
          note: string | null
          original_text: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id?: string | null
          corrected_text: string
          created_at?: string
          id?: string
          language?: string | null
          message_id?: string | null
          note?: string | null
          original_text: string
          status?: string
          user_id: string
        }
        Update: {
          chat_id?: string | null
          corrected_text?: string
          created_at?: string
          id?: string
          language?: string | null
          message_id?: string | null
          note?: string | null
          original_text?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "manipuri_corrections_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manipuri_corrections_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_servers: {
        Row: {
          api_key: string | null
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          updated_at: string | null
          url: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          updated_at?: string | null
          url: string
          user_id?: string | null
        }
        Update: {
          api_key?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          updated_at?: string | null
          url?: string
          user_id?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          chat_id: string
          content: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["message_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          content: string
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["message_role"]
          user_id: string
        }
        Update: {
          chat_id?: string
          content?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["message_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_paise: number
          created_at: string
          currency: string
          id: string
          plan: string
          razorpay_order_id: string
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          created_at?: string
          currency?: string
          id?: string
          plan: string
          razorpay_order_id: string
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          currency?: string
          id?: string
          plan?: string
          razorpay_order_id?: string
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          age: number | null
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          last_login_at: string | null
          plan: Database["public"]["Enums"]["subscription_plan"]
          preferred_language: string
          subscription_end: string | null
          subscription_start: string | null
          subscription_status: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          last_login_at?: string | null
          plan?: Database["public"]["Enums"]["subscription_plan"]
          preferred_language?: string
          subscription_end?: string | null
          subscription_start?: string | null
          subscription_status?: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          age?: number | null
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          last_login_at?: string | null
          plan?: Database["public"]["Enums"]["subscription_plan"]
          preferred_language?: string
          subscription_end?: string | null
          subscription_start?: string | null
          subscription_status?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      user_memory: {
        Row: {
          created_at: string
          favorite_topics: string[]
          interests: string[]
          language: string | null
          name: string | null
          notes: string[]
          occupation: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          favorite_topics?: string[]
          interests?: string[]
          language?: string | null
          name?: string | null
          notes?: string[]
          occupation?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          favorite_topics?: string[]
          interests?: string[]
          language?: string | null
          name?: string | null
          notes?: string[]
          occupation?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_message_totals: {
        Row: {
          message_count: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          message_count?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          message_count?: number
          updated_at?: string
          user_id?: string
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
          role: Database["public"]["Enums"]["app_role"]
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
      voice_trial_slots: {
        Row: {
          completed: boolean
          created_at: string
          reservation: string
          slot: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          reservation: string
          slot: number
          user_id: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          reservation?: string
          slot?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_paid_plan: {
        Args: {
          _end: string
          _expected_end?: string
          _expected_plan: Database["public"]["Enums"]["subscription_plan"]
          _order_id: string
          _payment_id: string
          _plan: Database["public"]["Enums"]["subscription_plan"]
          _signature: string
          _start: string
          _user_id: string
        }
        Returns: string
      }
      consume_image_credits: {
        Args: {
          _count: number
          _limit?: number
          _period_start?: string
          _user_id: string
        }
        Returns: number
      }
      expire_due_subscriptions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_admin_message_total: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_admin_user_activity: {
        Args: { user_ids: string[] }
        Returns: {
          chat_count: number
          message_count: number
          user_id: string
        }[]
      }
      get_effective_plan: {
        Args: { _user_id: string }
        Returns: {
          plan: string
          subscription_end: string
          subscription_start: string
          subscription_status: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_daily_usage: {
        Args: { _usage_date: string; _user_id: string }
        Returns: number
      }
      refund_daily_usage: {
        Args: { _usage_date: string; _user_id: string }
        Returns: number
      }
      refund_guest_trial: {
        Args: { p_charged_on: string; p_session_id: string }
        Returns: undefined
      }
      refund_image_credits:
        | { Args: { _count: number; _user_id: string }; Returns: number }
        | {
            Args: { _count: number; _period_start: string; _user_id: string }
            Returns: number
          }
      release_guest_message: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      reserve_guest_message: {
        Args: {
          p_guest_id: string
          p_ip_hint: string
          p_limit: number
          p_name: string
          p_user_agent: string
        }
        Returns: string
      }
      reserve_guest_trial: {
        Args: {
          p_guest_id: string
          p_ip_hint: string
          p_limit: number
          p_name: string
          p_user_agent: string
        }
        Returns: {
          charged_on: string
          session_id: string
        }[]
      }
      voice_trial: {
        Args: { _action: string; _reservation: string; _user_id: string }
        Returns: number
      }
    }
    Enums: {
      app_role: "admin" | "user"
      message_role: "user" | "assistant" | "system"
      subscription_plan: "free" | "pro" | "max"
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
      app_role: ["admin", "user"],
      message_role: ["user", "assistant", "system"],
      subscription_plan: ["free", "pro", "max"],
    },
  },
} as const
