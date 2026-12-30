#ifndef GIT_XDIFF_H
#define GIT_XDIFF_H

#include <limits.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define XDL_UNUSED __attribute__((unused))
#define XDL_BUG(n, ...) return n

void *malloc(size_t size);
void *calloc(size_t count, size_t size);
void *realloc(void *ptr, size_t size);
void *memcpy(void *to, const void *from, size_t size);
void *memset(void *to, int value, size_t size);
void *memchr(const void *from, int value, size_t size);
int memcmp(const void *a, const void *b, size_t size);
size_t strlen(const char *text);
int strncmp(const char *a, const char *b, size_t size);

#define xdl_malloc(size) malloc(size)
#define xdl_calloc(count, size) calloc(count, size)
#define xdl_realloc(ptr, size) realloc(ptr, size)
#define xdl_free(ptr) ((void)(ptr))

static inline int isspace(int c)
{
	return c == ' ' || (c >= '\t' && c <= '\r');
}

static inline int isalpha(int c)
{
	return (c | 32) >= 'a' && (c | 32) <= 'z';
}

static inline bool xdl_signed_add_overflows(long a, long b)
{
	long sum;
	return __builtin_add_overflow(a, b, &sum);
}

static inline bool xdl_st_add_overflow(size_t a, size_t b, size_t *out)
{
	return __builtin_add_overflow(a, b, out);
}

#define xdl_st_add3_overflow(a, b, c, out) \
	(xdl_st_add_overflow((a), (b), (out)) || \
	 xdl_st_add_overflow(*(out), (c), (out)))

#define xdl_st_add4_overflow(a, b, c, d, out) \
	(xdl_st_add3_overflow((a), (b), (c), (out)) || \
	 xdl_st_add_overflow(*(out), (d), (out)))

#define xdl_st_add5_overflow(a, b, c, d, e, out) \
	(xdl_st_add4_overflow((a), (b), (c), (d), (out)) || \
	 xdl_st_add_overflow(*(out), (e), (out)))

typedef void *xdl_regex_t;
typedef struct {
	long rm_so;
	long rm_eo;
} xdl_regmatch_t;

#define xdl_regexec_buf(preg, buf, size, nmatch, pmatch, eflags) \
	((void)(pmatch), 1)

#endif
