import {
  Keyboard,
  Mouse,
  Gamepad2,
  Monitor,
  Camera,
  Volume2,
  Mic,
  Cpu,
  Gpu,
  BatteryCharging,
  HardDrive,
  Wifi,
  MemoryStick,
  ClipboardCheck,
} from "lucide-react";
import { TestItem } from "@/app/data/tests";

export function TestIcon({
  name,
  className = "w-6 h-6",
}: {
  name: TestItem["iconName"];
  className?: string;
}) {
  switch (name) {
    case "network":
      return <Wifi className={className} />;
    case "disk":
      return <HardDrive className={className} />;
    case "memory":
      return <MemoryStick className={className} />;
    case "report":
      return <ClipboardCheck className={className} />;
    case "keyboard":
      return <Keyboard className={className} />;
    case "mouse":
      return <Mouse className={className} />;
    case "gamepad":
      return <Gamepad2 className={className} />;
    case "monitor":
      return <Monitor className={className} />;
    case "camera":
      return <Camera className={className} />;
    case "speaker":
      return <Volume2 className={className} />;
    case "mic":
      return <Mic className={className} />;
    case "cpu":
      return <Cpu className={className} />;
    case "gpu":
      return <Gpu className={className} />;
    case "battery":
      return <BatteryCharging className={className} />;
  }
}