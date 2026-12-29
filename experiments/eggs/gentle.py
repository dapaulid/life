"""Import first: one thread per process, idle priority. At most 4 processes."""
import ctypes
import os

for k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[k] = "1"
_k = ctypes.windll.kernel32
_k.GetCurrentProcess.restype = ctypes.c_void_p
assert _k.SetPriorityClass(ctypes.c_void_p(_k.GetCurrentProcess()), 0x40)
PROCESSES = 4
