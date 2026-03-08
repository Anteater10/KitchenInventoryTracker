// mobile/components/AddItemForm.tsx
// Thin wrapper around ItemForm for add mode. Kept for backward compatibility.
import ItemForm from "./ItemForm";
import type { Item } from "@/types/item";
import type { ScannedProduct } from "./ui/Camera/ScannedItemsList";

type AddItemFormProps = {
  householdId: string;
  onItemAdded?: (item: Item) => void;
  /** Called when multiple items are added at once (e.g. from scan). Use for batch add + single toast. */
  onItemsAdded?: (items: Item[]) => void;
  onCancel?: () => void;
  prefillData?: ScannedProduct | null;
  onPrefillConsumed?: () => void;
};

export default function AddItemForm({
  householdId,
  onItemAdded,
  onItemsAdded,
  onCancel,
  prefillData,
  onPrefillConsumed,
}: AddItemFormProps) {
  return (
    <ItemForm
      mode="add"
      householdId={householdId}
      onItemAdded={onItemAdded}
      onItemsAdded={onItemsAdded}
      onCancel={onCancel}
      prefillData={prefillData}
      onPrefillConsumed={onPrefillConsumed}
    />
  );
}
