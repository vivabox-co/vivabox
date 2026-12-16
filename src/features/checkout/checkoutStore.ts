import { clampQuantity } from "@/data/volumePricing"
import { create } from "zustand"
import { persist } from "zustand/middleware"
import { deliveryZoneFor } from "@/features/checkout/location"
import { EMPTY_STREET, streetLine, type StreetDraft } from "@/features/checkout/address"

type CheckoutBox = {
  slug: string
  name: string
  price: number
}

export type DeliveryMethod = "domicilio" | "retiro" | "digital"
export type DeliveryDestination = "self" | "recipient" | null

type Pricing = {
  subtotal: number
  delivery: number
  total: number
  discount?: number
}

type CheckoutState = {
  // PRODUCT
  box: CheckoutBox | null
  quantity: number
  // Logo de l'entreprise (effectif dès LOGO_MIN_BOXES, voir hasLogo)
  withLogo: boolean

  // BUYER
  buyerName: string
  buyerPhone: string
  buyerEmail: string

  // DELIVERY
  deliveryMethod: DeliveryMethod
  deliveryDestination: DeliveryDestination

  recipientName: string
  recipientPhone: string
  address: string
  city: string
  addressExtra: string // indicaciones para la entrega
  // Casillas de la dirección; « address » es la línea que resulta de ellas.
  street: StreetDraft
  addressComplement: string
  addressBarrio: string

  // PROMOTIONS (mock, only one active at a time)
  promoCode: string
  promoApplied: boolean

  // Envío el mismo día (Bogotá) — ver sameDay.ts
  sameDay: boolean
  // Envío en un día exacto — ver exactDay.ts. Excluye el « mismo día ».
  exactDay: boolean
  exactDate: string

  // BACKEND DATA (SOURCE OF TRUTH)
  pricing: Pricing | null
  pricingUpdatedAt: number | null
  isPricingLoading: boolean

  // SYSTEM
  ventaId: string | null

  // HYDRATION
  hasHydrated: boolean
  setHasHydrated: (value: boolean) => void

  // FUTURE
  multiBeneficiary: boolean

  // ACTIONS
  setBox: (box: CheckoutBox) => void
  setQuantity: (q: number) => void
  setWithLogo: (value: boolean) => void

  setBuyer: (data: {
    name: string
    phone: string
    email: string
  }) => void

  setDeliveryMethod: (method: DeliveryMethod) => void
  setDestination: (destination: DeliveryDestination) => void

  setRecipientInfo: (data: { name: string; phone: string }) => void
  setAddressInfo: (data: { address: string; city: string; addressExtra: string }) => void
  setStreet: (street: StreetDraft) => void
  setAddressArea: (data: { complement: string; barrio: string }) => void

  setPromo: (code: string, applied: boolean) => void
  setSameDay: (value: boolean) => void
  setExactDay: (selected: boolean, date?: string) => void

  setMultiBeneficiary: (value: boolean) => void

  setVentaId: (id: string | null) => void

  setPricing: (pricing: Pricing | null) => void
  setPricingLoading: (val: boolean) => void

  isValidForPayment: () => boolean

  reset: () => void
}

export const useCheckoutStore = create<CheckoutState>()(
  persist(
    (set, get) => ({
      // ======================
      // INITIAL STATE
      // ======================

      box: null,
      quantity: 1,
      withLogo: false,

      buyerName: "",
      buyerPhone: "",
      buyerEmail: "",

      deliveryMethod: "domicilio",
      deliveryDestination: null,

      recipientName: "",
      recipientPhone: "",
      address: "",
      city: "",
      addressExtra: "",
      street: EMPTY_STREET,
      addressComplement: "",
      addressBarrio: "",

      promoCode: "",
      promoApplied: false,

      sameDay: false,
      exactDay: false,
      exactDate: "",

      pricing: null,
      pricingUpdatedAt: null,
      isPricingLoading: false,

      ventaId: null,

      hasHydrated: false,
      multiBeneficiary: false,

      // ======================
      // ACTIONS
      // ======================

      setBox: (box) =>
        set({
          box,
          pricing: null,
          pricingUpdatedAt: null,
        }),

      setQuantity: (q) =>
        set({
          quantity: clampQuantity(q),
          pricing: null,
          pricingUpdatedAt: null,
        }),

      setWithLogo: (value) =>
        set({
          withLogo: value,
          pricing: null,
          pricingUpdatedAt: null,
        }),

      setBuyer: ({ name, phone, email }) =>
        set({
          buyerName: name,
          buyerPhone: phone,
          buyerEmail: email,
        }),

      setDeliveryMethod: (method) =>
        set({
          deliveryMethod: method,
          deliveryDestination: method === "domicilio" ? get().deliveryDestination : null,
          pricing: null,
          pricingUpdatedAt: null,
        }),

      setDestination: (destination) => set({ deliveryDestination: destination }),

      setRecipientInfo: ({ name, phone }) =>
        set({ recipientName: name, recipientPhone: phone }),

      setAddressInfo: ({ address, city, addressExtra }) =>
        set({
          address,
          city,
          addressExtra,
          // Otra zona = otro precio de envío.
          ...(deliveryZoneFor(city) !== deliveryZoneFor(get().city) && {
            pricing: null,
            pricingUpdatedAt: null,
          }),
        }),

      setStreet: (street) => set({ street, address: streetLine(street) }),

      setAddressArea: ({ complement, barrio }) =>
        set({ addressComplement: complement, addressBarrio: barrio }),

      setPromo: (code, applied) =>
        set({
          promoCode: code,
          promoApplied: applied,
        }),

      setSameDay: (value) =>
        set({
          sameDay: value,
          exactDay: false,
          pricing: null,
          pricingUpdatedAt: null,
        }),

      setExactDay: (selected, date) =>
        set({
          exactDay: selected,
          exactDate: date ?? get().exactDate,
          sameDay: false,
          pricing: null,
          pricingUpdatedAt: null,
        }),

      setMultiBeneficiary: (value) =>
        set({ multiBeneficiary: value }),

      setHasHydrated: (value) =>
        set({ hasHydrated: value }),

      setVentaId: (ventaId) => set({ ventaId }),

      setPricing: (pricing) =>
        set({
          pricing,
          pricingUpdatedAt: pricing ? Date.now() : null,
        }),

      setPricingLoading: (val) =>
        set({ isPricingLoading: val }),

      // ======================
      // VALIDATION
      // ======================

      isValidForPayment: () => {
        const {
          box,
          buyerName,
          buyerEmail,
          deliveryMethod,
          deliveryDestination,
          address,
          city,
          recipientName,
          recipientPhone,
          pricing,
        } = get()

        if (!box) return false
        if (!buyerName || !buyerEmail) return false

        if (deliveryMethod === "domicilio") {
          if (!deliveryDestination) return false
          if (!address || !deliveryZoneFor(city)) return false
          if (deliveryDestination === "recipient" && (!recipientName || !recipientPhone)) return false
        }

        // 🔥 IMPORTANT: pricing still required for payment step
        if (!pricing) return false

        return true
      },

      // ======================
      // RESET
      // ======================

      reset: () =>
        set({
          box: null,
          quantity: 1,
          withLogo: false,
          buyerName: "",
          buyerPhone: "",
          buyerEmail: "",

          deliveryMethod: "domicilio",
          deliveryDestination: null,

          recipientName: "",
          recipientPhone: "",
          address: "",
          city: "",
          addressExtra: "",
          street: EMPTY_STREET,
          addressComplement: "",
          addressBarrio: "",

          promoCode: "",
          promoApplied: false,

          sameDay: false,
          exactDay: false,
          exactDate: "",

          pricing: null,
          pricingUpdatedAt: null,
          isPricingLoading: false,

          ventaId: null,

          hasHydrated: false,
          multiBeneficiary: false,
        }),
    }),
    {
      name: "checkout-storage",

      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)
