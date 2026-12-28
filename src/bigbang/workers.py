"""Many processes for a whole night, without getting in the way."""

from __future__ import annotations

import os
import signal
import sys

# Two cores stay free, so that the computer can still be used.
DEFAULT_PROCESSES = max(1, (os.cpu_count() or 1) - 2)


def start_process() -> None:
    """For each process of a pool."""
    signal.signal(signal.SIGINT, signal.SIG_IGN)  # Ctrl+C is for the main process
    if sys.platform == "win32":
        import ctypes

        below_normal = 0x4000
        kernel = ctypes.windll.kernel32
        kernel.SetPriorityClass(ctypes.c_void_p(kernel.GetCurrentProcess()), below_normal)
    else:
        os.nice(10)


def stay_awake() -> None:
    """Windows would go to sleep in the middle of the night. The screen may turn off.
    Ends by itself with this process."""
    if sys.platform == "win32":
        import ctypes

        continuous, system_required = 0x80000000, 0x1
        ctypes.windll.kernel32.SetThreadExecutionState(continuous | system_required)
