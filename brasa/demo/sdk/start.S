# Entrada do programa e tabela de importações, lida depois por mkxex.py.
.text
.globl _start
_start:
  stwu 1,-32(1)
  mflr 0
  stw 0,36(1)
  bl main
  lwz 0,36(1)
  mtlr 0
  addi 1,1,32
  blr

.macro import name, lib, ord
  .text
  .balign 16
  .globl \name
\name:
  .long 0x01000000 | \ord, 0x01000000 | \ord, 0x60000000, 0x60000000
  .data
slot_\name: .long \ord
  .section .xeximports,"a"
  .long \lib, slot_\name, \name
.endm

import DbgPrint, 0, 0x003
import ExCreateThread, 0, 0x00D
import ExTerminateThread, 0, 0x019
import HalReturnToFirmware, 0, 0x028
import KeDelayExecutionThread, 0, 0x05A
import MmAllocatePhysicalMemoryEx, 0, 0x0BA
import MmFreePhysicalMemory, 0, 0x0BD
import MmGetPhysicalAddress, 0, 0x0BE
import NtAllocateVirtualMemory, 0, 0x0CC
import NtClose, 0, 0x0CF
import NtCreateEvent, 0, 0x0D1
import NtCreateSemaphore, 0, 0x0D5
import NtFreeVirtualMemory, 0, 0x0DC
import NtOpenFile, 0, 0x0DF
import NtReadFile, 0, 0x0F0
import NtReleaseSemaphore, 0, 0x0F3
import NtSetEvent, 0, 0x0F6
import NtWaitForSingleObjectEx, 0, 0x0FD
import NtWaitForMultipleObjectsEx, 0, 0x0FE
import RtlEnterCriticalSection, 0, 0x125
import RtlInitAnsiString, 0, 0x12C
import RtlInitializeCriticalSection, 0, 0x12E
import RtlLeaveCriticalSection, 0, 0x130
import KeTlsAlloc, 0, 0x152
import KeTlsGetValue, 0, 0x154
import KeTlsSetValue, 0, 0x155
import VdSwap, 0, 0x25B
import NaoExiste, 0, 0x3E7
import XamInputGetState, 1, 0x191

# void show_frame(pixels, width, height): monta os argumentos de VdSwap,
# com os dois últimos na pilha como na convenção do console.
.text
.globl show_frame
show_frame:
  stwu 1,-256(1)
  mflr 0
  stw 0,260(1)
  clrlwi 3,3,3            # endereço virtual -> físico
  stw 3,128(1)            # endereço do quadro
  stw 4,132(1)            # largura
  stw 5,136(1)            # altura
  slwi 6,4,17             # passo: (largura/32) << 22
  ori 6,6,2
  stw 6,160(1)
  ori 7,3,0x86            # formato 8_8_8_8, inverte bytes de 32 bits
  stw 7,164(1)
  addi 8,5,-1
  slwi 8,8,13
  addi 9,4,-1
  or 8,8,9
  stw 8,168(1)
  li 9,0xC14              # troca vermelho e azul: (2 | 1<<3 | 0<<6 | 3<<9) << 1
  stw 9,172(1)
  li 0,0
  stw 0,176(1)
  stw 0,180(1)
  addi 9,1,132
  stw 9,0x54(1)
  addi 9,1,136
  stw 9,0x5C(1)
  li 3,0
  addi 4,1,160
  li 5,0
  li 6,0
  li 7,0
  addi 8,1,128
  li 9,0
  li 10,0
  bl VdSwap
  lwz 0,260(1)
  mtlr 0
  addi 1,1,256
  blr
