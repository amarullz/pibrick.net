# Introducing piBrick Web RPIBoot: Boot Your CM5 eMMC Directly from a Web Browser

We're introducing **piBrick Web RPIBoot**, a new browser-based tool that makes it easier to prepare a Raspberry Pi Compute Module 5 (CM5) for eMMC access.

Traditionally, putting a CM5 into USB mass-storage mode requires running the `rpiboot` utility on a host computer. With piBrick Web RPIBoot, you can perform this boot process directly from a supported web browser—without installing the host-side utility.

## RPIBoot, Right in Your Browser

piBrick Web RPIBoot uses WebUSB to communicate with the CM5 bootloader and transfer the required boot files. The guided interface walks you through the process, from entering USB boot mode to connecting the second-stage bootloader.

Once the process completes, the CM5 eMMC should appear as a USB mass-storage drive on your computer.

You can then use your preferred imaging application, such as **Raspberry Pi Imager** or **balenaEtcher**, to install an operating system.

![Web RPIBoot](assets/img/media/tools/rpiboot-screenshot.jpeg)

## Designed for piBrick and CM5 Developers

The tool includes dedicated boot-mode instructions for:

- **piBrick** – Follow the onboard button sequence to enter USB boot mode.
- **Raspberry Pi CM5 IO Board** – Follow the nRPIBOOT jumper or switch procedure for your board revision.

The same browser-based workflow can be useful for developers and makers working with CM5-based hardware.

## Getting Started

1. Open [piBrick Web RPIBoot](https://rpiboot.pibrick.net/) using a recent Chromium-based browser such as Google Chrome or Microsoft Edge.
2. Connect your CM5 to the computer using a USB data cable.
3. Follow the on-screen instructions to enter USB boot mode.
4. Select the Raspberry Pi USB device when the browser requests permission.
5. Follow the second-stage connection prompt.
6. Once the session finishes, check that the eMMC appears as a USB drive.
7. Use Raspberry Pi Imager or balenaEtcher to flash your operating system.

**Note:** Web RPIBoot handles the USB bootloader process. It does not flash the eMMC itself. The browser must support WebUSB, and the website must be accessed over HTTPS.

<iframe class="youtube-embed" src="https://www.youtube-nocookie.com/embed/18BO6rDUFtQ" title="YouTube video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>

## Open Source

piBrick Web RPIBoot is available as an open-source project. You can explore the source code, report issues, and contribute through GitHub.

- **Launch:** [rpiboot.pibrick.net](https://rpiboot.pibrick.net/)
- **Source code:** [github.com/amarullz/pibrick-web-rpiboot](https://github.com/amarullz/pibrick-web-rpiboot)
- **piBrick website:** [pibrick.net](https://pibrick.net)

We hope this tool makes CM5 setup and eMMC access a little easier for the piBrick community and the wider Raspberry Pi maker community.
