export const BRAND_CONFIG = {
  productName:
    process.env.NEXT_PUBLIC_PRODUCT_NAME || "Sarbajira LogiCore",
  companyName:
    process.env.NEXT_PUBLIC_COMPANY_NAME || "Sarbajira Software Systems",
  shortTagline: "Enterprise Warehouse Dispatch & Shipment Intelligence",
  supportEmail: "dispatch-support@sarbajira.example",
  supportPhone: "+91 44 4000 8100",
  version: "1.0.0-rc1",
} as const;
