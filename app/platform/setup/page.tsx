import { PlatformProvisioner } from "@/components/platform-provisioner"

export default function PlatformSetupPage() {
  return <PlatformProvisioner configured={Boolean(process.env.PLATFORM_SETUP_SECRET)} />
}
