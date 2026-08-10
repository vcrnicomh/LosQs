import * as React from "react"
import type {
  ToastActionElement,
  ToastProps,
} from "@/components/ui/toast"
import { toast, useToast as useHookToast } from "@/components/ui/use-toast-hook"

export function useToast() {
  return useHookToast()
}
