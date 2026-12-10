// Wagon types. `value` is EXACTLY what the backend stores/accepts (model.AllWagonTypes);
// several can be selected, none = any wagon.
export const WAGON_OPTIONS = [
  { value: "کوپه ای 4 نفره", label: "کوپه‌ای ۴ نفره" },
  { value: "کوپه ای 6 نفره", label: "کوپه‌ای ۶ نفره" },
  { value: "سالنی 4 ردیفه", label: "سالنی ۴ ردیفه" },
];
// Price slider (0 = no limit). Raja prices are in rials.
export const PRICE = { max: 100_000_000, step: 1_000_000, unit: "ریال" };
