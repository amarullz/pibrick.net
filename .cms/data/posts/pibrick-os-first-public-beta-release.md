# piBrick OS: First Public Beta Release

We're excited to announce the first public beta release of **piBrick OS**, a custom Linux operating system developed specifically for piBrick handheld computers.

Built on **64-bit Raspberry Pi OS (Trixie)**, piBrick OS brings together the system configuration, hardware drivers, and desktop environment needed to provide a more integrated Linux experience on piBrick.

Our goal is simple: make getting started with piBrick easier, while retaining the flexibility and familiarity of the Raspberry Pi OS ecosystem.

## Two Editions, One Platform

The initial release comes with two editions, designed for different types of users.

### 1. Minimal Edition

A lightweight command-line environment for users who prefer a minimal Linux installation.

It's suitable for server-style operation, development, headless applications, or users who want to build their own desktop environment from scratch.

### 2. GNOME Edition

A slim but fully usable GNOME desktop environment, providing a familiar graphical experience right out of the box.

The GNOME edition includes:

- GNOME Shell and desktop session
- GNOME Settings and Control Center
- Files (Nautilus)
- Terminal
- GNOME Software
- GNOME Tweaks
- Chromium
- Raspberry Pi SD Card Copier
- Additional themes, icons, wallpapers, and extensions

Unnecessary bundled applications have been excluded to keep the image size manageable.

## Designed for piBrick Hardware

Unlike a standard Raspberry Pi OS installation, piBrick OS includes piBrick-specific system configuration and hardware drivers.

This means users don't have to start from a completely generic operating system installation and manually put together all the hardware-specific components.

The system also performs initial configuration automatically during the first boot. Depending on the setup process, the device may reboot automatically. Simply allow the initialization to finish before using the system.

## Getting Started

Installing piBrick OS is straightforward:

1. Download your preferred edition from the GitHub release page.
2. Download the accompanying SHA-256 checksum file.
3. Verify the downloaded image.
4. Extract the `.img` file from the `.img.xz` archive.
5. Flash the image to your storage device using Raspberry Pi Imager, Etcher, or another compatible imaging tool.
6. Boot your piBrick and allow the initial configuration to complete.

**Default login credentials:**

- Username: `pi`
- Password: `brick`

For detailed installation instructions and verified checksums, visit the official release page.

**[Download piBrick OS 0.1.0-BETA](https://github.com/amarullz/pibrick-os/releases/tag/0.1.0-BETA)**

## An Open-Source Project

piBrick OS is part of our ongoing effort to make piBrick a more complete and accessible open-source handheld computing platform.

This is our first public beta, and we consider it an important foundation for future development. There is still plenty of room for improvement, and feedback from the community will play an important role in shaping upcoming releases.

We welcome bug reports, compatibility feedback, suggestions, and contributions.

# Screenshots
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-33-49.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-33-58.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-34-08.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-34-21.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-34-33.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-34-49.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-35-14.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-35-31.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-35-45.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-35-55.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-16-04-36-31.png)
![Image](assets/img/media/pibrick-os/screenshot/Screenshot-From-2026-12-18-00-17-50.png)

## What's Next?

This beta release is just the beginning.

We plan to continue improving the piBrick software experience, refining hardware integration, and exploring additional desktop environments and features.

We want piBrick to remain an open and flexible platform where users can experiment, develop, and make the hardware their own.

Thank you to everyone who has supported the piBrick project and helped us get this far.

**Happy hacking!**

— The piBrick Team

---

**Useful Links**

- Website: https://pibrick.net
- piBrick OS Releases: https://github.com/amarullz/pibrick-os/releases
- Source Code: https://github.com/amarullz/pibrick-os
- Documentation: https://wiki.pibrick.net
- Community & Support: https://discord.gg/e9qUdJ4aVr
