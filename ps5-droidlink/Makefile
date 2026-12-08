# DroidLink para PS5 (payload ELF para o ps5-payload-sdk).
#
# Requisitos (veja o README):
#   - ps5-payload-sdk instalado e PS5_PAYLOAD_SDK apontando para ele
#   - pacotes do pacbrew: ps5-payload-sdl2 e ps5-payload-zlib
#
#   make            -> dist/DroidLink/ (pasta pronta para /data/homebrew)
#   make deploy     -> envia a pasta por FTP (ftpsrv na porta 2121)
#   make send       -> manda o .elf direto para o elfldr (porta 9021)

PS5_HOST ?= ps5
PS5_PORT ?= 9021
PS5_FTP  ?= ftp://$(PS5_HOST):2121

ifdef PS5_PAYLOAD_SDK
    include $(PS5_PAYLOAD_SDK)/toolchain/prospero.mk
else
    $(error PS5_PAYLOAD_SDK não definido. Ex.: export PS5_PAYLOAD_SDK=/opt/ps5-payload-sdk)
endif

ELF  := droidlink.elf
DIST := dist/DroidLink

SRCS := src/main.c src/rfb.c src/des.c src/keymap.c src/font.c src/view.c \
        src/config.c src/ps5_mouse.c

CFLAGS := -O2 -Wall -DDROIDLINK_PS5 \
          $(shell $(PKG_CONFIG) --cflags sdl2 zlib)
LDADD  := $(shell $(PKG_CONFIG) --static --libs sdl2 zlib) \
          -lSceUserService -lm

all: $(DIST)/eboot.elf $(DIST)/homebrew.js $(DIST)/sce_sys/icon0.png

$(ELF): $(SRCS) src/*.h
	$(CC) $(CFLAGS) -o $@ $(SRCS) $(LDADD)

$(DIST)/eboot.elf: $(ELF)
	mkdir -p $(DIST)
	cp $< $@

$(DIST)/homebrew.js: homebrew/DroidLink/homebrew.js
	mkdir -p $(DIST)
	cp $< $@

$(DIST)/sce_sys/icon0.png: homebrew/DroidLink/sce_sys/icon0.png
	mkdir -p $(DIST)/sce_sys
	cp $< $@

deploy: all
	curl --ftp-create-dirs -T $(DIST)/eboot.elf   "$(PS5_FTP)/data/homebrew/DroidLink/"
	curl --ftp-create-dirs -T $(DIST)/homebrew.js "$(PS5_FTP)/data/homebrew/DroidLink/"
	curl --ftp-create-dirs -T $(DIST)/sce_sys/icon0.png \
	     "$(PS5_FTP)/data/homebrew/DroidLink/sce_sys/"

send: $(ELF)
	$(PS5_DEPLOY) -h $(PS5_HOST) -p $(PS5_PORT) $<

clean:
	rm -rf $(ELF) dist

.PHONY: all deploy send clean
