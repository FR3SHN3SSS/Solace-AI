export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      ai_conversations: {
        Row: {
          created_at: string;
          id: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      ai_messages: {
        Row: {
          content: string;
          conversation_id: string;
          created_at: string;
          id: string;
          role: string;
          user_id: string;
        };
        Insert: {
          content: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          role: string;
          user_id: string;
        };
        Update: {
          content?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      eg_edges: {
        Row: {
          conversation_id: string | null;
          created_at: string;
          id: string;
          message_id: string | null;
          occurred_at: string;
          properties: Json;
          recovery_minutes: number | null;
          relation: Database["public"]["Enums"]["eg_edge_relation"];
          source_id: string;
          target_id: string;
          updated_at: string;
          user_id: string;
          weight: number;
        };
        Insert: {
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          message_id?: string | null;
          occurred_at?: string;
          properties?: Json;
          recovery_minutes?: number | null;
          relation: Database["public"]["Enums"]["eg_edge_relation"];
          source_id: string;
          target_id: string;
          updated_at?: string;
          user_id: string;
          weight?: number;
        };
        Update: {
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          message_id?: string | null;
          occurred_at?: string;
          properties?: Json;
          recovery_minutes?: number | null;
          relation?: Database["public"]["Enums"]["eg_edge_relation"];
          source_id?: string;
          target_id?: string;
          updated_at?: string;
          user_id?: string;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "eg_edges_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "eg_nodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "eg_edges_target_id_fkey";
            columns: ["target_id"];
            isOneToOne: false;
            referencedRelation: "eg_nodes";
            referencedColumns: ["id"];
          },
        ];
      };
      eg_nodes: {
        Row: {
          conversation_id: string | null;
          created_at: string;
          id: string;
          intensity: number | null;
          label: string;
          message_id: string | null;
          normalized_label: string;
          occurred_at: string;
          properties: Json;
          type: Database["public"]["Enums"]["eg_node_type"];
          updated_at: string;
          user_id: string;
          valence: number | null;
        };
        Insert: {
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          intensity?: number | null;
          label: string;
          message_id?: string | null;
          normalized_label: string;
          occurred_at?: string;
          properties?: Json;
          type: Database["public"]["Enums"]["eg_node_type"];
          updated_at?: string;
          user_id: string;
          valence?: number | null;
        };
        Update: {
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          intensity?: number | null;
          label?: string;
          message_id?: string | null;
          normalized_label?: string;
          occurred_at?: string;
          properties?: Json;
          type?: Database["public"]["Enums"]["eg_node_type"];
          updated_at?: string;
          user_id?: string;
          valence?: number | null;
        };
        Relationships: [];
      };
      exercise_progress: {
        Row: {
          completed_at: string;
          exercise_slug: string;
          id: string;
          reflection: string | null;
          user_id: string;
        };
        Insert: {
          completed_at?: string;
          exercise_slug: string;
          id?: string;
          reflection?: string | null;
          user_id: string;
        };
        Update: {
          completed_at?: string;
          exercise_slug?: string;
          id?: string;
          reflection?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      habit_logs: {
        Row: {
          created_at: string;
          habit_id: string;
          id: string;
          logged_on: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          habit_id: string;
          id?: string;
          logged_on?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          habit_id?: string;
          id?: string;
          logged_on?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_id_fkey";
            columns: ["habit_id"];
            isOneToOne: false;
            referencedRelation: "habits";
            referencedColumns: ["id"];
          },
        ];
      };
      habits: {
        Row: {
          archived: boolean;
          created_at: string;
          icon: string | null;
          id: string;
          name: string;
          target_per_week: number | null;
          user_id: string;
        };
        Insert: {
          archived?: boolean;
          created_at?: string;
          icon?: string | null;
          id?: string;
          name: string;
          target_per_week?: number | null;
          user_id: string;
        };
        Update: {
          archived?: boolean;
          created_at?: string;
          icon?: string | null;
          id?: string;
          name?: string;
          target_per_week?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      intervention_logs: {
        Row: {
          category: string | null;
          completed_at: string | null;
          context: string | null;
          conversation_id: string | null;
          created_at: string;
          effectiveness_score: number | null;
          emotions_after: string[] | null;
          emotions_before: string[] | null;
          energy_after: number | null;
          energy_before: number | null;
          id: string;
          intervention_label: string;
          metadata: Json;
          mood_after: number | null;
          mood_before: number | null;
          normalized_label: string;
          notes: string | null;
          recovery_minutes: number | null;
          started_at: string;
          stress_after: number | null;
          stress_before: number | null;
          trigger_label: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: string | null;
          completed_at?: string | null;
          context?: string | null;
          conversation_id?: string | null;
          created_at?: string;
          effectiveness_score?: number | null;
          emotions_after?: string[] | null;
          emotions_before?: string[] | null;
          energy_after?: number | null;
          energy_before?: number | null;
          id?: string;
          intervention_label: string;
          metadata?: Json;
          mood_after?: number | null;
          mood_before?: number | null;
          normalized_label: string;
          notes?: string | null;
          recovery_minutes?: number | null;
          started_at?: string;
          stress_after?: number | null;
          stress_before?: number | null;
          trigger_label?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          category?: string | null;
          completed_at?: string | null;
          context?: string | null;
          conversation_id?: string | null;
          created_at?: string;
          effectiveness_score?: number | null;
          emotions_after?: string[] | null;
          emotions_before?: string[] | null;
          energy_after?: number | null;
          energy_before?: number | null;
          id?: string;
          intervention_label?: string;
          metadata?: Json;
          mood_after?: number | null;
          mood_before?: number | null;
          normalized_label?: string;
          notes?: string | null;
          recovery_minutes?: number | null;
          started_at?: string;
          stress_after?: number | null;
          stress_before?: number | null;
          trigger_label?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      journal_entries: {
        Row: {
          content: string;
          created_at: string;
          detected_mood: string | null;
          id: string;
          themes: string[] | null;
          title: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          detected_mood?: string | null;
          id?: string;
          themes?: string[] | null;
          title?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          detected_mood?: string | null;
          id?: string;
          themes?: string[] | null;
          title?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      memories: {
        Row: {
          archived: boolean;
          category: Database["public"]["Enums"]["memory_category"];
          content: string;
          created_at: string;
          embedding: string | null;
          id: string;
          importance: number;
          last_used_at: string | null;
          metadata: Json;
          source: string;
          source_ref: string | null;
          summary: string | null;
          updated_at: string;
          use_count: number;
          user_id: string;
        };
        Insert: {
          archived?: boolean;
          category: Database["public"]["Enums"]["memory_category"];
          content: string;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          importance?: number;
          last_used_at?: string | null;
          metadata?: Json;
          source?: string;
          source_ref?: string | null;
          summary?: string | null;
          updated_at?: string;
          use_count?: number;
          user_id: string;
        };
        Update: {
          archived?: boolean;
          category?: Database["public"]["Enums"]["memory_category"];
          content?: string;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          importance?: number;
          last_used_at?: string | null;
          metadata?: Json;
          source?: string;
          source_ref?: string | null;
          summary?: string | null;
          updated_at?: string;
          use_count?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      mood_entries: {
        Row: {
          created_at: string;
          emotions: string[] | null;
          energy: number | null;
          id: string;
          mood: number;
          notes: string | null;
          sleep: number | null;
          stress: number | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          emotions?: string[] | null;
          energy?: number | null;
          id?: string;
          mood: number;
          notes?: string | null;
          sleep?: number | null;
          stress?: number | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          emotions?: string[] | null;
          energy?: number | null;
          id?: string;
          mood?: number;
          notes?: string | null;
          sleep?: number | null;
          stress?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      prediction_snapshots: {
        Row: {
          computed_at: string;
          confidence: number | null;
          created_at: string;
          id: string;
          pattern_type: string;
          payload: Json;
          sample_size: number | null;
          updated_at: string;
          user_id: string;
          window_days: number | null;
        };
        Insert: {
          computed_at?: string;
          confidence?: number | null;
          created_at?: string;
          id?: string;
          pattern_type: string;
          payload?: Json;
          sample_size?: number | null;
          updated_at?: string;
          user_id: string;
          window_days?: number | null;
        };
        Update: {
          computed_at?: string;
          confidence?: number | null;
          created_at?: string;
          id?: string;
          pattern_type?: string;
          payload?: Json;
          sample_size?: number | null;
          updated_at?: string;
          user_id?: string;
          window_days?: number | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          age: number | null;
          ai_tone: string | null;
          created_at: string;
          experience: string | null;
          goals: string[] | null;
          id: string;
          last_check_in: string | null;
          onboarded: boolean;
          preferred_name: string | null;
          reminder_time: string | null;
          streak: number;
          updated_at: string;
        };
        Insert: {
          age?: number | null;
          ai_tone?: string | null;
          created_at?: string;
          experience?: string | null;
          goals?: string[] | null;
          id: string;
          last_check_in?: string | null;
          onboarded?: boolean;
          preferred_name?: string | null;
          reminder_time?: string | null;
          streak?: number;
          updated_at?: string;
        };
        Update: {
          age?: number | null;
          ai_tone?: string | null;
          created_at?: string;
          experience?: string | null;
          goals?: string[] | null;
          id?: string;
          last_check_in?: string | null;
          onboarded?: boolean;
          preferred_name?: string | null;
          reminder_time?: string | null;
          streak?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      thought_records: {
        Row: {
          alternative_thought: string | null;
          automatic_thought: string;
          created_at: string;
          emotion: string | null;
          emotion_intensity: number | null;
          evidence_against: string | null;
          evidence_for: string | null;
          id: string;
          new_emotion: string | null;
          new_intensity: number | null;
          situation: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          alternative_thought?: string | null;
          automatic_thought: string;
          created_at?: string;
          emotion?: string | null;
          emotion_intensity?: number | null;
          evidence_against?: string | null;
          evidence_for?: string | null;
          id?: string;
          new_emotion?: string | null;
          new_intensity?: number | null;
          situation: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          alternative_thought?: string | null;
          automatic_thought?: string;
          created_at?: string;
          emotion?: string | null;
          emotion_intensity?: number | null;
          evidence_against?: string | null;
          evidence_for?: string | null;
          id?: string;
          new_emotion?: string | null;
          new_intensity?: number | null;
          situation?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_profile_insights: {
        Row: {
          communication_style: Json;
          created_at: string;
          emotional_tendencies: Json;
          last_updated_at: string;
          personality: Json;
          recurring_problems: Json;
          resilience: Json;
          stress_patterns: Json;
          summary: string | null;
          update_count: number;
          updated_at: string;
          user_id: string;
          values: Json;
          version: number;
        };
        Insert: {
          communication_style?: Json;
          created_at?: string;
          emotional_tendencies?: Json;
          last_updated_at?: string;
          personality?: Json;
          recurring_problems?: Json;
          resilience?: Json;
          stress_patterns?: Json;
          summary?: string | null;
          update_count?: number;
          updated_at?: string;
          user_id: string;
          values?: Json;
          version?: number;
        };
        Update: {
          communication_style?: Json;
          created_at?: string;
          emotional_tendencies?: Json;
          last_updated_at?: string;
          personality?: Json;
          recurring_problems?: Json;
          resilience?: Json;
          stress_patterns?: Json;
          summary?: string | null;
          update_count?: number;
          updated_at?: string;
          user_id?: string;
          values?: Json;
          version?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      eg_avg_recovery: {
        Args: { p_since?: string; p_user_id: string };
        Returns: {
          avg_recovery_minutes: number;
          intervention_label: string;
          sessions: number;
        }[];
      };
      eg_top_nodes: {
        Args: {
          p_limit?: number;
          p_since?: string;
          p_type: Database["public"]["Enums"]["eg_node_type"];
          p_user_id: string;
        };
        Returns: {
          avg_intensity: number;
          last_seen: string;
          normalized_label: string;
          occurrences: number;
        }[];
      };
      intervention_effectiveness: {
        Args: {
          p_limit?: number;
          p_min_sessions?: number;
          p_since?: string;
          p_user_id: string;
        };
        Returns: {
          avg_effectiveness: number;
          avg_energy_delta: number;
          avg_mood_delta: number;
          avg_recovery_minutes: number;
          avg_stress_delta: number;
          category: string;
          intervention_label: string;
          last_used: string;
          normalized_label: string;
          rank_score: number;
          sessions: number;
        }[];
      };
      intervention_effectiveness_by_trigger: {
        Args: { p_min_sessions?: number; p_since?: string; p_user_id: string };
        Returns: {
          avg_effectiveness: number;
          avg_mood_delta: number;
          avg_recovery_minutes: number;
          normalized_label: string;
          sessions: number;
          trigger_label: string;
        }[];
      };
      match_memories: {
        Args: {
          filter_categories?: Database["public"]["Enums"]["memory_category"][];
          match_count?: number;
          min_similarity?: number;
          p_user_id: string;
          query_embedding: string;
        };
        Returns: {
          category: Database["public"]["Enums"]["memory_category"];
          content: string;
          id: string;
          importance: number;
          metadata: Json;
          similarity: number;
          summary: string;
        }[];
      };
      predict_bad_days_by_dow: {
        Args: { p_bad_threshold?: number; p_since?: string; p_user_id: string };
        Returns: {
          avg_mood: number;
          avg_stress: number;
          bad_day_count: number;
          bad_day_ratio: number;
          dow: number;
          entries: number;
        }[];
      };
      predict_recurring_stressors: {
        Args: {
          p_limit?: number;
          p_min_occurrences?: number;
          p_since?: string;
          p_user_id: string;
        };
        Returns: {
          avg_intensity: number;
          last_seen: string;
          normalized_label: string;
          occurrences: number;
          source: string;
        }[];
      };
      predict_seasonal_mood: {
        Args: { p_since?: string; p_user_id: string };
        Returns: {
          avg_energy: number;
          avg_mood: number;
          avg_sleep: number;
          avg_stress: number;
          entries: number;
          month: number;
        }[];
      };
      predict_sleep_mood_correlation: {
        Args: { p_since?: string; p_user_id: string };
        Returns: {
          avg_mood_high_sleep: number;
          avg_mood_low_sleep: number;
          correlation: number;
          paired_days: number;
        }[];
      };
      predict_work_stress: {
        Args: { p_since?: string; p_user_id: string };
        Returns: {
          avg_stress: number;
          last_seen: string;
          occurrences: number;
          peak_hour: number;
          source: string;
        }[];
      };
      touch_memories_used: {
        Args: { p_ids: string[]; p_user_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      eg_edge_relation:
        | "triggered"
        | "led_to"
        | "addressed_by"
        | "resulted_in"
        | "followed_by"
        | "co_occurred"
        | "used_for";
      eg_node_type: "mood" | "trigger" | "distortion" | "behavior" | "intervention" | "outcome";
      memory_category:
        | "life_event"
        | "goal"
        | "relationship"
        | "routine"
        | "trigger"
        | "coping_strategy"
        | "preference";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      eg_edge_relation: [
        "triggered",
        "led_to",
        "addressed_by",
        "resulted_in",
        "followed_by",
        "co_occurred",
        "used_for",
      ],
      eg_node_type: ["mood", "trigger", "distortion", "behavior", "intervention", "outcome"],
      memory_category: [
        "life_event",
        "goal",
        "relationship",
        "routine",
        "trigger",
        "coping_strategy",
        "preference",
      ],
    },
  },
} as const;
