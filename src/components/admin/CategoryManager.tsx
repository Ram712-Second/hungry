import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import type { Category } from "@/types";
import { menuService } from "@/services/menuService";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/helpers";

interface CategoryManagerProps {
  categories: Category[];
  businessId: string;
  onChanged: () => void;
}

/** Add, rename and reorder menu categories (section 7.5). */
export function CategoryManager({ categories, businessId, onChanged }: CategoryManagerProps) {
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);

  const rename = async (category: Category, name: string) => {
    const next = name.trim();
    if (!next || next === category.name) return;
    setBusy(true);
    try {
      await menuService.saveCategory({ ...category, name: next });
      toast.success("Category renamed");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const current = categories[index];
    const target = categories[targetIndex];
    setBusy(true);
    try {
      await menuService.saveCategory({ ...current, sort: targetIndex + 1 });
      await menuService.saveCategory({ ...target, sort: index + 1 });
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    const name = newName.trim();
    if (!name) {
      toast.error("Enter a category name first.");
      return;
    }
    setBusy(true);
    try {
      await menuService.saveCategory({
        id: `cat_${Math.random().toString(36).slice(2, 8)}`,
        businessId,
        name,
        sort: categories.length + 1,
      });
      setNewName("");
      toast.success("Category added");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Categories</CardTitle>
        <CardDescription>Add, rename or reorder the tabs customers see on the menu.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-2">
          {categories.map((category, index) => (
            <li
              key={category.id}
              className="flex items-center gap-2 rounded-lg border bg-background p-2"
            >
              <Input
                defaultValue={category.name}
                disabled={busy}
                aria-label={`Rename ${category.name}`}
                onBlur={(event) => void rename(category, event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                className="h-9 flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                disabled={busy || index === 0}
                onClick={() => void move(index, -1)}
                aria-label={`Move ${category.name} up`}
              >
                <ChevronUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                disabled={busy || index === categories.length - 1}
                onClick={() => void move(index, 1)}
                aria-label={`Move ${category.name} down`}
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <Input
            value={newName}
            disabled={busy}
            placeholder="New category name"
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void add();
            }}
            className="h-9 flex-1"
          />
          <Button type="button" variant="outline" size="sm" className="h-9" disabled={busy} onClick={() => void add()}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
