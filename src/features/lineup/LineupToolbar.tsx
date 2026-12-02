import { useState } from "react";
import { Copy, MoreHorizontal, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PromptDialog } from "@/components/PromptDialog";
import { useTeamStore, type TeamLineup } from "@/store/useTeamStore";

type Dialog = "new" | "rename" | "duplicate" | "delete" | null;

type LineupToolbarProps = {
  lineup: TeamLineup;
  canEdit: boolean;
  championship: boolean;
  onChampionshipChange: (value: boolean) => void;
  onSuggest: () => void;
};

export function LineupToolbar({ lineup, canEdit, championship, onChampionshipChange, onSuggest }: LineupToolbarProps) {
  const lineups = useTeamStore((s) => s.lineups);
  const saveState = useTeamStore((s) => s.saveState);
  const { setActiveLineup, createLineup, renameLineup, deleteLineup } = useTeamStore.getState();
  const [dialog, setDialog] = useState<Dialog>(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={lineup.id} onValueChange={setActiveLineup}>
        <SelectTrigger className="w-full sm:w-64" aria-label="Lineup">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {lineups.map((l) => (
            <SelectItem key={l.id} value={l.id}>
              {l.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {canEdit && (
        <>
          <Button onClick={onSuggest} className="bg-accent text-accent-foreground hover:bg-accent/90">
            <Sparkles /> Suggest
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Lineup actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onClick={() => setDialog("new")}>
                <Plus /> New lineup
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setDialog("duplicate")}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setDialog("rename")}>
                <Pencil /> Rename
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onClick={() => setDialog("delete")}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}

      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={championship}
          onChange={(e) => onChampionshipChange(e.target.checked)}
        />
        Conference champs (2 extra AA)
      </label>

      <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
        {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : saveState === "error" ? "Save failed" : ""}
      </span>

      <PromptDialog
        open={dialog === "new"}
        title="New lineup"
        description="Start an empty lineup. Everyone on your team will see it."
        initialValue=""
        confirmLabel="Create"
        onConfirm={(title) => void createLineup(title)}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <PromptDialog
        open={dialog === "duplicate"}
        title="Duplicate lineup"
        description="Copy this lineup so you can try changes without losing it."
        initialValue={`${lineup.title} (copy)`}
        confirmLabel="Duplicate"
        onConfirm={(title) => void createLineup(title, lineup.slots)}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <PromptDialog
        open={dialog === "rename"}
        title="Rename lineup"
        description="Give this lineup a name, such as the meet it's for."
        initialValue={lineup.title}
        confirmLabel="Rename"
        onConfirm={(title) => void renameLineup(lineup.id, title)}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <PromptDialog
        open={dialog === "delete"}
        title={`Delete "${lineup.title}"?`}
        description="This removes the lineup for everyone on your team. It cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => void deleteLineup(lineup.id)}
        onOpenChange={(o) => !o && setDialog(null)}
      />
    </div>
  );
}
