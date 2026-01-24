
export type Item = {
  id: string;
  household_id: string;
  name: string;
  purchase_date: string; // ISO format
  expiration_date: string; // ISO format
  days_left: number;
  quantity: number;
};

