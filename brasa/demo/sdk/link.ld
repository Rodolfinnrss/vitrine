ENTRY(_start)
SECTIONS {
  . = 0x82001000;
  .text : { *(.text .text.*) }
  .rodata : ALIGN(16) { *(.rodata .rodata.*) }
  .xeximports : { *(.xeximports) }
  .data : ALIGN(4096) { *(.data .data.*) *(.sdata .sdata.*) }
  .bss : ALIGN(128) { *(.bss .bss.*) *(.sbss .sbss.*) *(COMMON) }
  /DISCARD/ : { *(.comment) *(.note*) *(.eh_frame*) *(.gnu*) }
}
