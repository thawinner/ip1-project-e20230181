// A category as the API sends it; dates become ISO strings in UTC ("…Z") in the JSON
export interface Category {
  id: number;
  name: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}
