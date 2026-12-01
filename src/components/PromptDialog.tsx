import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type PromptDialogProps = {
  open: boolean;
  title: string;
  description: string;
  /** Show a text field; omit for a plain confirmation. */
  initialValue?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (value: string) => void;
  onOpenChange: (open: boolean) => void;
};

/** Small replacement for window.prompt / window.confirm. */
export function PromptDialog({
  open,
  title,
  description,
  initialValue,
  confirmLabel,
  destructive,
  onConfirm,
  onOpenChange,
}: PromptDialogProps) {
  const [value, setValue] = useState(initialValue ?? "");
  useEffect(() => {
    if (open) setValue(initialValue ?? "");
  }, [open, initialValue]);

  const hasInput = initialValue !== undefined;
  const submit = () => {
    if (hasInput && !value.trim()) return;
    onConfirm(value.trim());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="grid gap-4"
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {hasInput && (
            <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} aria-label={title} />
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
