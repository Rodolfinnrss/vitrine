# Testes do teclado e mouse no PC (sem PS5).
#   make test                       mapeador e leitor do PS5
#   make test HYDROID=<pasta>       também a ligação com a Unity (um Hydroid com o patch)
CC ?= gcc
CFLAGS ?= -std=gnu11 -O1 -g -Wall -Wextra -Werror -fsanitize=address,undefined
OUT ?= build

.PHONY: test clean
test: $(OUT)/test_kbm_map $(OUT)/test_kbm_ps5 $(if $(HYDROID),$(OUT)/test_kbm_unity)
	$(OUT)/test_kbm_map
	$(OUT)/test_kbm_ps5
	$(if $(HYDROID),$(OUT)/test_kbm_unity)

$(OUT):
	mkdir -p $@

$(OUT)/test_kbm_map: src/kbm_map.c src/kbm_map.h tests/test_kbm_map.c | $(OUT)
	$(CC) $(CFLAGS) -Isrc src/kbm_map.c tests/test_kbm_map.c -lm -o $@

$(OUT)/test_kbm_ps5: src/kbm_ps5.c src/kbm_ps5.h tests/test_kbm_ps5.c | $(OUT)
	$(CC) $(CFLAGS) -DKBM_PS5_TEST -Isrc src/kbm_ps5.c tests/test_kbm_ps5.c -o $@

$(OUT)/test_kbm_unity: src/kbm_map.c src/kbm_unity.inc tests/test_kbm_unity.c | $(OUT)
	@grep -q droid_kbm_editing $(HYDROID)/src/mapper.h || { echo "$(HYDROID): sem o patch (bash aplicar.sh $(HYDROID))"; exit 1; }
	$(CC) $(CFLAGS) -Wno-unused-function -Isrc -I$(HYDROID)/src src/kbm_map.c tests/test_kbm_unity.c -lm -o $@

clean:
	rm -rf $(OUT)
