#include "git-xdiff.h"

#define PAGE 65536
#define ALIGN 8

extern unsigned char __heap_base;
static size_t heap;

void heap_reset(void)
{
	heap = ((size_t)&__heap_base + ALIGN - 1) & ~(size_t)(ALIGN - 1);
}

void *malloc(size_t size)
{
	size_t end, have = __builtin_wasm_memory_size(0) * PAGE;
	size_t start = heap + ALIGN;

	if (__builtin_add_overflow(start, size, &end) || end > SIZE_MAX - PAGE)
		return NULL;
	end = (end + ALIGN - 1) & ~(size_t)(ALIGN - 1);
	if (end > have &&
	    __builtin_wasm_memory_grow(0, (end - have + PAGE - 1) / PAGE) == SIZE_MAX)
		return NULL;
	*(size_t *)heap = size;
	heap = end;
	return (void *)start;
}

void *calloc(size_t count, size_t size)
{
	size_t total;
	void *ptr;

	if (__builtin_mul_overflow(count, size, &total) || !(ptr = malloc(total)))
		return NULL;
	return memset(ptr, 0, total);
}

void *realloc(void *ptr, size_t size)
{
	size_t old = ptr ? *(size_t *)((char *)ptr - ALIGN) : 0;
	void *next;

	if (ptr && size <= old)
		return ptr;
	if (!(next = malloc(size)))
		return NULL;
	return old ? memcpy(next, ptr, old) : next;
}

void *memcpy(void *to, const void *from, size_t size)
{
	unsigned char *at = to;
	const unsigned char *source = from;
	while (size--)
		*at++ = *source++;
	return to;
}

void *memset(void *to, int value, size_t size)
{
	unsigned char *at = to;
	while (size--)
		*at++ = (unsigned char)value;
	return to;
}

void *memchr(const void *from, int value, size_t size)
{
	const unsigned char *at = from;
	for (; size--; at++)
		if (*at == (unsigned char)value)
			return (void *)at;
	return NULL;
}

int memcmp(const void *a, const void *b, size_t size)
{
	const unsigned char *x = a, *y = b;
	for (; size--; x++, y++)
		if (*x != *y)
			return *x - *y;
	return 0;
}

size_t strlen(const char *text)
{
	const char *at = text;
	while (*at)
		at++;
	return at - text;
}

int strncmp(const char *a, const char *b, size_t size)
{
	for (; size--; a++, b++)
		if (*a != *b || !*a)
			return (unsigned char)*a - (unsigned char)*b;
	return 0;
}
