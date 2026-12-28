all: Forum.ttf

Forum.ttf: forum.py
	python3 forum.py

test: Forum.ttf
	python3 test.py
	python3 Forum.ttf --help

.PHONY: all test
