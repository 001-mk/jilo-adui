// Stable API values shared by the storefront and seller catalog.
export const products = [
  { value: "vegetables", label: "Vegetables" }, { value: "fruits", label: "Fruits" },
  { value: "furniture", label: "Furniture" }, { value: "steel", label: "Steel products" },
  { value: "clothing", label: "Clothing" },
];
export const services = [
  { value: "electronics-repair", label: "Electronics repair" }, { value: "house-repair", label: "House repair" },
  { value: "gardening", label: "Gardening" }, { value: "painting", label: "Painting" },
  { value: "other-service", label: "Other services" },
];
export const departments = [...products, ...services];
export const departmentName = (key?: string) => departments.find(d => d.value === key)?.label;
export const isService = (key?: string) => services.some(d => d.value === key);
