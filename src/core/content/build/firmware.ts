import type { FirmwareContent } from '@core/content/types'
export const firmwareContent = {
    title: 'Firmware',
    eyebrow: 'RAK10722 · MFD firmware',
    lede: 'Install MFD firmware on the RAK10722 Starter Kit (RAK4631 core) over USB, in your browser.',
    connectCta: 'Connect a Node',
    meshtastic: {
        label: 'Official Meshtastic Flasher',
        href: 'https://flasher.meshtastic.org',
    },
    firmwareRepo: {
        label: 'MFD firmware on GitHub',
        href: 'https://github.com/mesh-fire-detection/firmware',
    },
    usb: {
        title: 'Update over USB',
        lede: 'Use Chrome or Edge on a computer. This updater does not erase settings, keys or channels.',
        enter: 'Enter update mode',
        flash: 'Flash firmware',
        unsupported:
            'This browser cannot complete USB flashing here. Use Chrome or Edge on a computer, or use the official Meshtastic Flasher.',
        steps: [
            'Plug in the node with a USB data cable. Disconnect it on Connect a Node and close other apps using it. Press Enter update mode and select its USB port.',
            'When the RAK4631 drive appears, press Flash firmware, select that drive and allow access.',
            'Wait for the node to restart, then set it up and register it below.',
        ],
        driveHelp:
            'RAK4631 drive already visible? Skip Enter update mode. No drive? Quickly press the node’s reset button twice.',
        states: {
            idle: '',
            rebooting: 'Asking the node to restart into update mode…',
            bootloader: 'Wait for the RAK4631 drive, then press Flash firmware.',
            selecting: 'Choose the RAK4631 drive…',
            fetching: 'Loading and checking the firmware…',
            writing: 'Writing the firmware onto the drive…',
            done: 'Firmware copied. When the node restarts, set it up below to confirm its build.',
            busy: 'The port is already open. Disconnect it on Connect a Node or in another app and try again.',
            timeout:
                'The node did not answer. Quickly press its reset button twice, then select the RAK4631 drive with Flash firmware.',
            failed: 'Update could not be confirmed. Reconnect and check the build before retrying.',
            wrongDrive: 'That folder is not a RAK4631 bootloader drive. Choose the RAK4631 drive.',
            unpublished: 'The server has no firmware release to install yet. Try again later.',
        },
    },
    setup: {
        title: 'Set up and register',
        lede: 'Writes the private MFD channel, the US radio settings and the name for the node’s kind, checks them after the node restarts, then registers the node to your account.',
        kindLabel: 'Node kind',
        kinds: {
            auto: 'Auto',
            base: 'Base',
            sensor: 'Sensor',
            cellular: 'Cellular',
            wifi: 'Wi-Fi',
            vision: 'Vision',
        },
        kindNote:
            'Auto asks the node: a Notecard makes it Cellular, Wi-Fi with MQTT makes it Wi-Fi, an air or particle sensor makes it a Sensor, anything else a Base. Pick Vision yourself. Base relays the mesh; Sensor reports readings; Cellular and Wi-Fi forward to the server. Other settings, keys and history stay as they are.',
        action: 'Set up node',
        signIn: 'Sign in to get the private channel and register the node.',
        signInLink: 'Sign in',
        states: {
            idle: '',
            selecting: 'Choose the node’s USB port…',
            loading: 'Getting the channel settings…',
            reading: 'Reading the node’s settings…',
            detecting: 'Asking the node what hardware it has…',
            writing: 'Writing the channel, radio settings and name…',
            restarting: 'Waiting for the node to restart…',
            checking: 'Checking the node’s settings…',
            registering: 'Registering the node…',
            done: 'Set up and registered as',
            unavailable: 'The server could not give out the private channel. Try again later.',
            busy: 'The port is already open. Disconnect it on Connect a Node or in another app and try again.',
            timeout: 'The node did not answer. Unplug it, plug it back in and try again.',
            mismatch: 'The node restarted with other settings than were written. Try again.',
            unregistered:
                'The node is set up, but registering it failed. Connect it on Connect a Node while signed in to register it.',
            failed: 'Setup could not be confirmed. Reconnect the node and try again.',
        },
    },
    update: {
        title: 'Firmware update',
        status: {
            current: 'Up to date',
            outdated: 'An older MFD build is installed. Update to the current build.',
            other: 'This node runs another firmware build. Install the MFD build to use it in the network.',
            unknown: 'The node has not reported its firmware version yet.',
        },
        steps: [
            'Disconnect this node here and plug it into your computer over USB.',
            'Open Firmware below. Press Enter update mode, then Flash firmware and choose the RAK4631 drive.',
            'After the restart, set it up there, then reconnect here and check the build.',
        ],
        cta: 'Open Firmware',
        keepNote: 'Chrome or Edge on a computer. Updating keeps settings; do not factory erase.',
    },
} as const satisfies FirmwareContent
