import { DriverVoiceConnectClient } from "@/components/driver/DriverVoiceConnectClient";

export default async function DriverConnectTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <DriverVoiceConnectClient pairingToken={token} />;
}
