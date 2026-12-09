# Testes do teclado e mouse e do runtime de C++ no PC (sem PS5).
#   make test                       mapeador, leitor do PS5 e runtime de C++
#   make test HYDROID=<pasta>       também a ligação com a Unity e a leitura da classe Application
#                                   (um Hydroid com o patch)
CC ?= gcc
CFLAGS ?= -std=gnu11 -O1 -g -Wall -Wextra -Werror -fsanitize=address,undefined
OUT ?= build

.PHONY: test clean
test: $(OUT)/test_kbm_map $(OUT)/test_kbm_ps5 $(OUT)/test_cxx_runtime $(if $(HYDROID),$(OUT)/test_kbm_unity $(OUT)/test_game_file)
	$(OUT)/test_kbm_map
	$(OUT)/test_kbm_ps5
	$(OUT)/test_cxx_runtime 2>/dev/null
	$(if $(HYDROID),$(OUT)/test_kbm_unity)
	$(if $(HYDROID),$(OUT)/test_game_file)

$(OUT):
	mkdir -p $@

$(OUT)/test_kbm_map: src/kbm_map.c src/kbm_map.h tests/test_kbm_map.c | $(OUT)
	$(CC) $(CFLAGS) -Isrc src/kbm_map.c tests/test_kbm_map.c -lm -o $@

$(OUT)/test_kbm_ps5: src/kbm_ps5.c src/kbm_ps5.h tests/test_kbm_ps5.c | $(OUT)
	$(CC) $(CFLAGS) -DKBM_PS5_TEST -Isrc src/kbm_ps5.c tests/test_kbm_ps5.c -o $@

$(OUT)/test_cxx_runtime: src/cxx_runtime.c src/cxx_runtime.h tests/test_cxx_runtime.c | $(OUT)
	$(CC) $(CFLAGS) -pthread -Isrc src/cxx_runtime.c tests/test_cxx_runtime.c -o $@

$(OUT)/test_kbm_unity: src/kbm_map.c src/kbm_unity.inc tests/test_kbm_unity.c | $(OUT)
	@grep -q droid_kbm_editing $(HYDROID)/src/mapper.h || { echo "$(HYDROID): sem o patch (bash aplicar.sh $(HYDROID))"; exit 1; }
	$(CC) $(CFLAGS) -Wno-unused-function -Isrc -I$(HYDROID)/src src/kbm_map.c tests/test_kbm_unity.c -lm -o $@

# a classe Application do jogo: o manifesto binário e o classes.dex (game_file.c do Hydroid)
$(OUT)/test_game_file: tests/test_game_file.c | $(OUT)
	@grep -q dex_superclass $(HYDROID)/src/game_file.h || { echo "$(HYDROID): sem o patch (bash aplicar.sh $(HYDROID))"; exit 1; }
	$(CC) $(CFLAGS) -Wno-error -w -I$(HYDROID)/src -I$(HYDROID)/third_party/stb $(HYDROID)/src/game_file.c tests/test_game_file.c -lz -lm -o $@

clean:
	rm -rf $(OUT)
