import { format } from "date-fns";
import { es } from "date-fns/locale";

export function formatCurrency(value: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(value);
}

export function formatDate(dateString: string) {
  return format(new Date(dateString), "dd MMM yyyy, HH:mm", { locale: es });
}

export function formatShortDate(dateString: string) {
  return format(new Date(dateString), "dd MMM yyyy", { locale: es });
}
