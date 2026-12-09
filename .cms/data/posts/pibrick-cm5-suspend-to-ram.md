# Suspend-to-RAM Comes to piBrick — Your Handheld Can Finally Sleep

**A major update for Raspberry Pi handhelds is here. And it works beautifully on piBrick!**

One of the long-awaited features for Raspberry Pi handheld projects has finally arrived: **Suspend-to-RAM support for Raspberry Pi 5 and Compute Module 5.**

With this update, piBrick can behave more like a laptop. Instead of shutting down or remaining fully powered on, you can suspend the system, keep your applications and desktop state in memory, and quickly resume exactly where you left off.

I've tested this on piBrick, and it just works. Suspend, wake up, and continue using the device without going through a full boot process.

## A Big Step Forward for Raspberry Pi Handhelds

Suspend-to-RAM introduces a proper sleep state. The system preserves its running state in RAM while the CPU and most peripherals are powered down. When you wake it up, Linux resumes from where it stopped. Your applications remain open, and you don't need to go through the boot process again.

This is particularly important for handheld computers like piBrick. You can use your device, put it to sleep when you're done, and pick it up again whenever you need it.

## See It in Action

Here's a quick demonstration of Suspend-to-RAM working on piBrick:

<iframe class="youtube-embed" src="https://www.youtube-nocookie.com/embed/lp0DuLxF4Dk" title="YouTube video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>

## Update Your piBrick Drivers First

Before enabling Suspend-to-RAM, make sure you're running the **latest piBrick drivers**.

The new suspend implementation requires drivers to properly handle power-state transitions. Devices and peripherals need to restore their configurations after the system wakes up.

I've tested the updated driver setup with Suspend-to-RAM on piBrick, and the result is working smoothly. If you're using an older piBrick driver release, update it before trying this feature. Follow the latest driver installation or update instructions from the piBrick project.

## How to Enable Suspend-to-RAM

Raspberry Pi currently provides this feature as a preview, so you'll need to enable beta software and update your system.

### Requirements

- Raspberry Pi Compute Module 5.
- 64-bit Raspberry Pi OS (Trixie).
- Booting from SD card, eMMC, or NVMe.
- Latest piBrick drivers.
- Internet access and a spare SD card for bootloader recovery.

USB and network boot are not recommended for this preview.

### Step 1 — Update the Bootloader

A normal bootloader update through the usual A/B update mechanism is not sufficient.

1. Open **Raspberry Pi Imager** on another computer.
2. Select the bootloader recovery image.
3. Write it to a spare SD card.
4. Insert the recovery SD card into your piBrick.
5. Power on the device and allow the recovery process to complete.

The recovery image fully rewrites the bootloader. The preview requires a bootloader dated **2026-12-02 or newer**.

After recovery finishes, remove the recovery SD card and boot normally from your existing storage.

### Step 2 — Enable Beta Software

Open a terminal on piBrick and run:

```bash
sudo raspi-config
```

Navigate to:

**Advanced Options → Beta access → Enable beta software**

Confirm the selection and exit `raspi-config`.

### Step 3 — Update Raspberry Pi OS

Run:

```bash
sudo apt update
sudo apt full-upgrade
```

When the update finishes, reboot:

```bash
sudo reboot
```

### Step 4 — Check the Kernel

The preview requires the Raspberry Pi 5/CM5 optimized kernel, `kernel_2712.img`, with kernel version **6.18.66 or newer**.

Check the running kernel:

```bash
uname -r
```

Also make sure your boot configuration is not forcing the system to use `kernel8.img`. Suspend support is not enabled in that alternative kernel configuration.

### Step 5 — Try Suspend-to-RAM

Once everything is updated, run:

```bash
systemctl suspend
```

Your piBrick should enter suspend mode. To wake it up, press the power button. The system should resume your previous session without a full reboot.

You can also use the Suspend option from the desktop power menu when available.

## What About Power Consumption?

Suspend-to-RAM is designed to consume significantly less power than leaving the system running.

Raspberry Pi reports measurements of approximately **230–370 mW** in suspend on Raspberry Pi 5. Actual consumption varies by board and configuration. These are Raspberry Pi 5 measurements, not a guaranteed piBrick battery-consumption figure.

For a battery-powered handheld, this makes it much more practical to put the device away without shutting down and then quickly continue later.

## A Note About Preview Support

Although Suspend-to-RAM is already working well, Raspberry Pi currently labels it as a preview feature.

The recommended configuration is 64-bit Raspberry Pi OS Trixie, booting from SD, eMMC, or NVMe. USB and network boot are not recommended yet.

If you encounter issues, you can report them in the [Raspberry Pi beta testing forum](https://forums.raspberrypi.com/viewtopic.php?t=402132).

## Further Reading & References

- **[Raspberry Pi Official Announcement — Suspend to RAM comes to Raspberry Pi 5](https://www.raspberrypi.com/news/suspend-to-ram-comes-to-raspberry-pi-5/)** — The official announcement explaining the feature and preview.
- **[Raspberry Pi Forums — Pi 5: Suspend to RAM](https://forums.raspberrypi.com/viewtopic.php?t=402132)** — Technical requirements, installation instructions, known limitations, and feedback.
- **[Jeff Geerling — You can FINALLY put your Raspberry Pi to sleep!](https://www.youtube.com/watch?v=Aes0EE5R8S0)** — A video walkthrough demonstrating the feature, power consumption, and wake-up behavior.

## A New Chapter for piBrick

This is one of the most exciting software improvements for Raspberry Pi-based handheld computers.

A handheld computer should be ready when you need it. Being able to suspend your piBrick, put it away, and quickly continue where you left off makes the experience much closer to using a conventional laptop.

A big thank you to the Raspberry Pi team and everyone involved in making this possible.

**Update your drivers, enable Suspend-to-RAM, and give your piBrick a proper sleep!**
