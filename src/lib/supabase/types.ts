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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      athlete_projections: {
        Row: {
          athlete_id: string
          event: Database["public"]["Enums"]["gym_event"]
          note: string | null
          projected_score: number
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          event: Database["public"]["Enums"]["gym_event"]
          note?: string | null
          projected_score: number
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          athlete_id?: string
          event?: Database["public"]["Enums"]["gym_event"]
          note?: string | null
          projected_score?: number
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "athlete_projections_athlete_id_team_id_fkey"
            columns: ["athlete_id", "team_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "athlete_projections_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      athletes: {
        Row: {
          created_at: string
          grad_year: number | null
          hometown: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grad_year?: number | null
          hometown?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          grad_year?: number | null
          hometown?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "athletes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      competitions: {
        Row: {
          created_at: string
          date: string
          id: string
          is_home: boolean | null
          location: string | null
          meet_type: Database["public"]["Enums"]["meet_type"]
          name: string
          notes: string | null
          opponents: string[]
          season_id: string
          source: string | null
          team_id: string
          team_place: number | null
          team_score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          is_home?: boolean | null
          location?: string | null
          meet_type?: Database["public"]["Enums"]["meet_type"]
          name: string
          notes?: string | null
          opponents?: string[]
          season_id: string
          source?: string | null
          team_id: string
          team_place?: number | null
          team_score?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          is_home?: boolean | null
          location?: string | null
          meet_type?: Database["public"]["Enums"]["meet_type"]
          name?: string
          notes?: string | null
          opponents?: string[]
          season_id?: string
          source?: string | null
          team_id?: string
          team_place?: number | null
          team_score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "competitions_season_id_team_id_fkey"
            columns: ["season_id", "team_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "competitions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      lineup_slots: {
        Row: {
          athlete_id: string
          event: Database["public"]["Enums"]["gym_event"]
          lineup_id: string
          slot: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          event: Database["public"]["Enums"]["gym_event"]
          lineup_id: string
          slot: number
          team_id: string
        }
        Update: {
          athlete_id?: string
          event?: Database["public"]["Enums"]["gym_event"]
          lineup_id?: string
          slot?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lineup_slots_athlete_id_team_id_fkey"
            columns: ["athlete_id", "team_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "lineup_slots_lineup_id_team_id_fkey"
            columns: ["lineup_id", "team_id"]
            isOneToOne: false
            referencedRelation: "lineups"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "lineup_slots_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      lineups: {
        Row: {
          competition_id: string | null
          created_at: string
          created_by: string | null
          id: string
          season_id: string | null
          team_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          competition_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          season_id?: string | null
          team_id: string
          title: string
          updated_at?: string
        }
        Update: {
          competition_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          season_id?: string | null
          team_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lineups_competition_id_team_id_fkey"
            columns: ["competition_id", "team_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "lineups_season_id_team_id_fkey"
            columns: ["season_id", "team_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "lineups_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      routines: {
        Row: {
          athlete_id: string
          competition_id: string
          created_at: string
          d_score: number | null
          e_score: number | null
          event: Database["public"]["Enums"]["gym_event"]
          event_place: number | null
          fell: boolean | null
          final_score: number
          id: string
          judge_deductions: number[] | null
          lineup_position: number | null
          neutral_deductions: number
          status: Database["public"]["Enums"]["routine_status"] | null
          stick_bonus: number
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          competition_id: string
          created_at?: string
          d_score?: number | null
          e_score?: number | null
          event: Database["public"]["Enums"]["gym_event"]
          event_place?: number | null
          fell?: boolean | null
          final_score: number
          id?: string
          judge_deductions?: number[] | null
          lineup_position?: number | null
          neutral_deductions?: number
          status?: Database["public"]["Enums"]["routine_status"] | null
          stick_bonus?: number
          team_id: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          competition_id?: string
          created_at?: string
          d_score?: number | null
          e_score?: number | null
          event?: Database["public"]["Enums"]["gym_event"]
          event_place?: number | null
          fell?: boolean | null
          final_score?: number
          id?: string
          judge_deductions?: number[] | null
          lineup_position?: number | null
          neutral_deductions?: number
          status?: Database["public"]["Enums"]["routine_status"] | null
          stick_bonus?: number
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "routines_athlete_id_team_id_fkey"
            columns: ["athlete_id", "team_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "routines_competition_id_team_id_fkey"
            columns: ["competition_id", "team_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "routines_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          created_at: string
          end_date: string | null
          id: string
          name: string
          start_date: string | null
          team_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date?: string | null
          id?: string
          name: string
          start_date?: string | null
          team_id: string
          year: number
        }
        Update: {
          created_at?: string
          end_date?: string | null
          id?: string
          name?: string
          start_date?: string | null
          team_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "seasons_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["team_role"]
          team_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["team_role"]
          team_id: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["team_role"]
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invites_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          invited_by: string | null
          role: Database["public"]["Enums"]["team_role"]
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["team_role"]
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["team_role"]
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          coaches_can_invite: boolean
          created_at: string
          id: string
          name: string
          short_name: string | null
          stick_bonus: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coaches_can_invite?: boolean
          created_at?: string
          id?: string
          name: string
          short_name?: string | null
          stick_bonus?: number
          updated_at?: string
        }
        Update: {
          coaches_can_invite?: boolean
          created_at?: string
          id?: string
          name?: string
          short_name?: string | null
          stick_bonus?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      athlete_event_stats: {
        Row: {
          athlete_id: string | null
          avg_d: number | null
          avg_e: number | null
          avg_score: number | null
          best_score: number | null
          event: Database["public"]["Enums"]["gym_event"] | null
          fall_known: number | null
          falls: number | null
          last_competed: string | null
          meet_routines: number | null
          routines: number | null
          score_stddev: number | null
          season_id: string | null
          team_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "routines_athlete_id_team_id_fkey"
            columns: ["athlete_id", "team_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id", "team_id"]
          },
          {
            foreignKeyName: "routines_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_invite: { Args: { invite_id: string }; Returns: string }
      create_team: { Args: { name: string; short_name?: string | null }; Returns: string }
      team_staff: {
        Args: { team_id: string }
        Returns: {
          user_id: string
          email: string
          role: Database["public"]["Enums"]["team_role"]
          created_at: string
        }[]
      }
      replace_lineup_slots: {
        Args: { p_lineup_id: string; p_slots: Json; p_expected_updated_at?: string }
        Returns: string
      }
    }
    Enums: {
      gym_event: "FX" | "PH" | "SR" | "VT" | "PB" | "HB"
      meet_type:
        | "dual"
        | "tri"
        | "quad"
        | "invitational"
        | "conference"
        | "national"
        | "individual"
        | "intrasquad"
        | "practice"
        | "other"
      routine_status: "counted" | "aa_extra" | "exhibition" | "individual"
      team_role: "owner" | "coach" | "viewer"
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
      gym_event: ["FX", "PH", "SR", "VT", "PB", "HB"],
      meet_type: [
        "dual",
        "tri",
        "quad",
        "invitational",
        "conference",
        "national",
        "individual",
        "intrasquad",
        "practice",
        "other",
      ],
      routine_status: ["counted", "aa_extra", "exhibition", "individual"],
      team_role: ["owner", "coach", "viewer"],
    },
  },
} as const
