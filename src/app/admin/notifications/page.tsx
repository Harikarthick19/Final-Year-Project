"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectNative, Textarea } from "@/components/ui/input";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { NotificationType } from "@/types/logistics";

const MESSAGE_TEMPLATES: Record<NotificationType, string> = {
  SHIPMENT_CREATED:
    "Your shipment {{trackingId}} has been registered and scheduled for dispatch.",
  SHIPMENT_COLLECTED:
    "Your shipment {{trackingId}} has been collected by your driver.",
  SHIPMENT_DISPATCHED:
    "Your shipment {{trackingId}} is now on the way.",
  SHIPMENT_DELAYED:
    "Your shipment {{trackingId}} is taking slightly longer than expected. Check your tracking link for the updated arrival time.",
  REVISED_ETA:
    "Updated delivery time available for shipment {{trackingId}}.",
  OUT_FOR_DELIVERY:
    "Your shipment {{trackingId}} is out for delivery today.",
  SHIPMENT_DELIVERED:
    "Your shipment {{trackingId}} has been delivered.",
  DELIVERY_UNSUCCESSFUL:
    "Delivery for shipment {{trackingId}} could not be completed. Our team will contact you to reschedule.",
};

export default function NotificationsPage() {
  const mounted = useMounted();
  const notifications = useLogisticsStore((s) => s.notifications);
  const shipments = useLogisticsStore((s) => s.shipments);
  const dispatchCustomerNotification = useLogisticsStore(
    (s) => s.dispatchCustomerNotification
  );
  const addToast = useLogisticsStore((s) => s.addToast);

  const [selectedShipmentId, setSelectedShipmentId] = React.useState("");
  const [selectedType, setSelectedType] =
    React.useState<NotificationType>("REVISED_ETA");
  const [customMessage, setCustomMessage] = React.useState(
    MESSAGE_TEMPLATES.REVISED_ETA.replace("{{trackingId}}", "SHP-2026-1001")
  );

  const effectiveShipmentId = selectedShipmentId || shipments[0]?.id || "";
  if (!mounted) return null;

  const updatePreview = (nextId: string, nextType: NotificationType) => {
    const sh = shipments.find((s) => s.id === nextId);
    setCustomMessage(
      MESSAGE_TEMPLATES[nextType].replace(
        "{{trackingId}}",
        sh?.trackingId ?? "SHP-2026-1001"
      )
    );
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const sh = shipments.find((s) => s.id === effectiveShipmentId);
    if (!sh) return;
    dispatchCustomerNotification({
      shipment: sh,
      type: selectedType,
      eventKey: `${sh.id}:MSG_${Date.now()}`,
      message: customMessage,
    });
    addToast({
      title: "Message Sent",
      description: `Update sent to ${sh.customer.name}.`,
      variant: "success",
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
          Customer Messages
        </h1>
        <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
          Review delivery updates sent to customers and dispatch manual notices.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Send Update</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSend} className="space-y-4 text-sm">
              <div>
                <label className="mb-1.5 block font-medium">Shipment</label>
                <SelectNative
                  value={effectiveShipmentId}
                  onChange={(e) => {
                    setSelectedShipmentId(e.target.value);
                    updatePreview(e.target.value, selectedType);
                  }}
                >
                  {shipments.slice(0, 20).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.trackingId} — {s.deliveryLocation.city}
                    </option>
                  ))}
                </SelectNative>
              </div>
              <div>
                <label className="mb-1.5 block font-medium">Message Type</label>
                <SelectNative
                  value={selectedType}
                  onChange={(e) => {
                    const nextType = e.target.value as NotificationType;
                    setSelectedType(nextType);
                    updatePreview(effectiveShipmentId, nextType);
                  }}
                >
                  {(Object.keys(MESSAGE_TEMPLATES) as NotificationType[]).map(
                    (t) => (
                      <option key={t} value={t}>
                        {t.replace(/_/g, " ")}
                      </option>
                    )
                  )}
                </SelectNative>
              </div>
              <div>
                <label className="mb-1.5 block font-medium">Message</label>
                <Textarea
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" className="w-full">
                <Send className="h-4 w-4" /> Send Message
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader>
            <CardTitle>Messages Sent ({notifications.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-[#E5E5EA] dark:divide-[#2A2D34]">
              {notifications.slice(0, 25).map((n) => (
                <div
                  key={n.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-6 py-4 text-sm"
                >
                  <div className="max-w-xl space-y-1">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/shipments/${n.shipmentId}`}
                        className="font-semibold text-[#0071E3] hover:underline dark:text-[#409CFF]"
                      >
                        {n.shipmentTrackingId}
                      </Link>
                      <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                        to {n.recipientName}
                      </span>
                    </div>
                    <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                      {n.message}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]">
                      <CheckCircle2 className="h-3 w-3" /> Sent
                    </span>
                    <p className="mt-1 text-[#6E6E73] dark:text-[#A1A1AA]">
                      {formatDateTime(n.timestamp)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
