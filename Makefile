all: Forum.ttf

Forum.ttf: forum.py server.py index.html caret.js live.js
	python3 forum.py -o $@.new
	mv $@.new $@

test: Forum.ttf
	python3 test.py
	python3 test_server.py

demo: Forum.ttf
	mkdir -p local
	test -e local/Demo.ttf || cp Forum.ttf local/Demo.ttf
	python3 local/Demo.ttf serve --port 3799

.PHONY: all test demo
